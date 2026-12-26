const TICKER_MAP_URL="https://www.sec.gov/files/company_tickers.json";
const SUBMISSIONS_BASE="https://data.sec.gov/submissions/";
const TIMEOUT_MS=12000;
const MAX_BODY=8_000_000;
let tickerMapCache=null;
let tickerMapExpires=0;
const companyCache=new Map();

function clean(value,max=300){
 if(typeof value!=="string")return "";
 let out="";
 for(const character of value){
  const code=character.charCodeAt(0);
  out+=code<32||code===127?" ":character;
 }
 return out.trim().split(" ").filter(Boolean).join(" ").slice(0,max);
}
function normalizeTicker(value){
 const ticker=clean(value,16).toUpperCase();
 if(!/^[A-Z0-9.-]{1,16}$/.test(ticker))throw Object.assign(new Error("Enter a valid US-listed ticker symbol."),{status:400});
 return ticker;
}
async function readJson(response){
 const length=Number(response.headers.get("content-length")||0);
 if(length>MAX_BODY)throw new Error("SEC response exceeded the size limit.");
 const body=await response.text();
 if(body.length>MAX_BODY)throw new Error("SEC response exceeded the size limit.");
 try{return JSON.parse(body);}catch{throw new Error("SEC returned invalid JSON.");}
}
async function secGet(url,userAgent){
 const response=await fetch(url,{headers:{Accept:"application/json","User-Agent":userAgent,"Accept-Encoding":"gzip, deflate"},signal:AbortSignal.timeout(TIMEOUT_MS),redirect:"error"});
 if(!response.ok)throw Object.assign(new Error(response.status===403||response.status===429?"SEC temporarily limited this request. Try again later.":"SEC returned HTTP "+response.status+"."),{status:response.status===429?503:502});
 return readJson(response);
}
async function getTickerMap(userAgent){
 if(tickerMapCache&&tickerMapExpires>Date.now())return tickerMapCache;
 if(!tickerMapPromise){
  tickerMapPromise=secGet(TICKER_MAP_URL,userAgent).then(data=>{
   const map=new Map();
   for(const item of Object.values(data||{})){
    const ticker=clean(item?.ticker,16).toUpperCase();
    const cik=Number(item?.cik_str);
    if(/^[A-Z0-9.-]{1,16}$/.test(ticker)&&Number.isInteger(cik)&&cik>0)map.set(ticker,{ticker,cik,name:clean(item.title,180)});
   }
   if(!map.size)throw new Error("SEC ticker directory returned no usable companies.");
   tickerMapCache=map;tickerMapExpires=Date.now()+24*60*60*1000;
   return map;
  }).finally(()=>{tickerMapPromise=null;});
 }
 return tickerMapPromise;
}
let tickerMapPromise=null;
function filingUrl(cik,accession,document){
 const accessionPath=String(accession||"").replace(/-/g,"");
 const doc=clean(document,180);
 if(!/^[0-9]{10}$/.test(String(cik))||!/^[0-9]{18}$/.test(accessionPath)||! /^[A-Za-z0-9][A-Za-z0-9._-]{0,179}$/.test(doc)||doc==="."||doc==="..")return null;
 return "https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accessionPath+"/"+encodeURIComponent(doc);
}
export function normalizeRecentFilings(recent={},cik,limit=12){
 const forms=Array.isArray(recent.form)?recent.form:[];
 const accessions=Array.isArray(recent.accessionNumber)?recent.accessionNumber:[];
 const dates=Array.isArray(recent.filingDate)?recent.filingDate:[];
 const docs=Array.isArray(recent.primaryDocument)?recent.primaryDocument:[];
 const descriptions=Array.isArray(recent.primaryDocDescription)?recent.primaryDocDescription:[];
 const out=[];
 for(let i=0;i<Math.min(forms.length,accessions.length,dates.length,docs.length);i++){
  const url=filingUrl(cik,accessions[i],docs[i]);
  if(!url||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(dates[i]||"")))continue;
  out.push({form:clean(forms[i],20),filedAt:dates[i],description:clean(descriptions[i]||forms[i],160),accession:accessions[i],url});
  if(out.length>=limit)break;
 }
 return out;
}
export function secProviderStatus(){
 return {id:"sec",configured:Boolean(process.env.SEC_USER_AGENT?.trim()),requiresKey:false,requiresContactUserAgent:true,source:"U.S. Securities and Exchange Commission EDGAR"};
}
export async function getSecCompanyOverview(symbol){
 const ticker=normalizeTicker(symbol);
 const userAgent=clean(process.env.SEC_USER_AGENT,200);
 if(userAgent.length<10)throw Object.assign(new Error("SEC access is not configured. Set SEC_USER_AGENT in the server environment to an AETHER identifier and a monitored contact email."),{status:503});
 const map=await getTickerMap(userAgent);
 const company=map.get(ticker);
 if(!company)throw Object.assign(new Error("Ticker not found in the SEC company directory. Check the symbol or try a US-listed company."),{status:404});
 const cached=companyCache.get(company.cik);
 if(cached&&cached.expires>Date.now())return {...cached.value,cache:"hit"};
 const cik=String(company.cik).padStart(10,"0");
 const data=await secGet(SUBMISSIONS_BASE+"CIK"+cik+".json",userAgent);
 const recent=data.filings?.recent||{};
 const filings=normalizeRecentFilings(recent,cik,12);
 const result={
  company:{name:clean(data.name||company.name,180),ticker,cik,exchanges:Array.isArray(data.exchanges)?data.exchanges.map(x=>clean(x,40)).filter(Boolean):[]},
  source:"SEC EDGAR submissions API",
  sourceUrl:"https://www.sec.gov/edgar/search/",
  retrievedAt:new Date().toISOString(),
  filings
 };
 companyCache.set(company.cik,{value:result,expires:Date.now()+15*60*1000});
 if(companyCache.size>250){const oldest=companyCache.keys().next().value;companyCache.delete(oldest);}
 return {...result,cache:"miss"};
}

const FACT_METRICS=[
 {label:"Revenue",tags:["RevenueFromContractWithCustomerExcludingAssessedTax","SalesRevenueNet","Revenues"],unit:"USD"},
 {label:"Net income",tags:["NetIncomeLoss","ProfitLoss"],unit:"USD"},
 {label:"Total assets",tags:["Assets"],unit:"USD"},
 {label:"Total liabilities",tags:["Liabilities"],unit:"USD"},
 {label:"Cash and equivalents",tags:["CashAndCashEquivalentsAtCarryingValue","CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"],unit:"USD"},
 {label:"Operating cash flow",tags:["NetCashProvidedByUsedInOperatingActivities"],unit:"USD"},
 {label:"Gross profit",tags:["GrossProfit"],unit:"USD"},
 {label:"Diluted EPS",tags:["EarningsPerShareDiluted"],unit:"USD/shares"}
];
const fundamentalsCache=new Map();
function latestFact(companyFacts,metric){
 for(const tag of metric.tags){
  const fact=companyFacts?.facts?.["us-gaap"]?.[tag];
  if(!fact?.units)continue;
  const units=Object.keys(fact.units);
  const unit=units.find(value=>value===metric.unit)||units.find(value=>value.startsWith(metric.unit))||units[0];
  if(!unit)continue;
  const rows=fact.units[unit].filter(row=>["10-K","10-Q","20-F","40-F","6-K"].includes(row.form)&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(row.filed||"")&&Number.isFinite(row.val));
  rows.sort((a,b)=>String(b.filed).localeCompare(String(a.filed))||String(b.end||"").localeCompare(String(a.end||"")));
  const row=rows[0];
  if(row)return {name:metric.label,value:row.val,unit,periodEnd:row.end||null,periodStart:row.start||null,form:row.form,filedAt:row.filed,tag};
 }
 return null;
}
export async function getSecCompanyFundamentals(symbol){
 const ticker=normalizeTicker(symbol);
 const userAgent=clean(process.env.SEC_USER_AGENT,200);
 if(userAgent.length<10)throw Object.assign(new Error("SEC access is not configured. Set SEC_USER_AGENT to an AETHER identifier and monitored contact email."),{status:503});
 const map=await getTickerMap(userAgent),company=map.get(ticker);
 if(!company)throw Object.assign(new Error("Ticker not found in the SEC company directory."),{status:404});
 const cached=fundamentalsCache.get(company.cik);
 if(cached&&cached.expires>Date.now())return {...cached.value,cache:"hit"};
 const cik=String(company.cik).padStart(10,"0");
 const data=await secGet("https://data.sec.gov/api/xbrl/companyfacts/CIK"+cik+".json",userAgent);
 const metrics=FACT_METRICS.map(metric=>latestFact(data,metric)).filter(Boolean);
 if(!metrics.length)throw Object.assign(new Error("SEC XBRL company facts are not available for this filer."),{status:404});
 const result={company:{name:clean(data.entityName||company.name,180),ticker,cik},source:"SEC EDGAR XBRL companyfacts",sourceUrl:"https://www.sec.gov/search-filings/edgar-application-programming-interfaces",retrievedAt:new Date().toISOString(),metrics};
 fundamentalsCache.set(company.cik,{value:result,expires:Date.now()+30*60*1000});
 if(fundamentalsCache.size>250)fundamentalsCache.delete(fundamentalsCache.keys().next().value);
 return {...result,cache:"miss"};
}
