const BASE="https://finnhub.io/api/v1";
const TIMEOUT_MS=10000;
const MAX_BODY=2_000_000;
const quoteCache=new Map();
const candleCache=new Map();
function ticker(value){
 const symbol=typeof value==="string"?value.trim().toUpperCase():"";
 if(!/^[A-Z0-9.-]{1,16}$/.test(symbol))throw Object.assign(new Error("Enter a valid US stock ticker."),{status:400});
 return symbol;
}
function apiKey(){
 const key=typeof process.env.FINNHUB_API_KEY==="string"?process.env.FINNHUB_API_KEY.trim():"";
 if(!key)throw Object.assign(new Error("Live US stock quotes are not configured. Add FINNHUB_API_KEY to the AETHER server environment."),{status:503});
 return key;
}
async function getJson(url,key){
 const response=await fetch(url,{headers:{Accept:"application/json","X-Finnhub-Token":key},signal:AbortSignal.timeout(TIMEOUT_MS),redirect:"error"});
 if(!response.ok)throw Object.assign(new Error(response.status===429?"Market-data provider rate limit reached. Try again later.":response.status===403?"Market-data provider denied this request; check API plan and symbol coverage.":"Market-data provider returned HTTP "+response.status+"."),{status:response.status===429?503:502});
 const length=Number(response.headers.get("content-length")||0);
 if(length>MAX_BODY)throw new Error("Market-data response exceeded the size limit.");
 const body=await response.text();
 if(body.length>MAX_BODY)throw new Error("Market-data response exceeded the size limit.");
 try{return JSON.parse(body);}catch{throw new Error("Market-data provider returned invalid JSON.");}
}
function validNumber(value){return typeof value==="number"&&Number.isFinite(value);}
export function marketDataStatus(){
 return {provider:"Finnhub",configured:Boolean(process.env.FINNHUB_API_KEY?.trim()),coverage:"US stock quotes; candle history depends on Finnhub plan and symbol coverage",quoteMode:"on-demand; no background polling"};
}
export async function getMarketQuote(input){
 const symbol=ticker(input),key=apiKey(),cached=quoteCache.get(symbol);
 if(cached&&cached.expires>Date.now())return {...cached.value,cache:"hit"};
 const url=new URL(BASE+"/quote");url.searchParams.set("symbol",symbol);
 const data=await getJson(url,key);
 if(!validNumber(data.c)||data.c<=0||!validNumber(data.pc)||data.pc<=0)throw Object.assign(new Error("No valid quote was returned for this ticker. Check the symbol and provider coverage."),{status:404});
 const quote={symbol,price:data.c,change:validNumber(data.d)?data.d:null,changePercent:validNumber(data.dp)?data.dp:null,high:validNumber(data.h)?data.h:null,low:validNumber(data.l)?data.l:null,open:validNumber(data.o)?data.o:null,previousClose:data.pc,provider:"Finnhub",retrievedAt:new Date().toISOString()};
 quoteCache.set(symbol,{value:quote,expires:Date.now()+30000});
 if(quoteCache.size>250)quoteCache.delete(quoteCache.keys().next().value);
 return {...quote,cache:"miss"};
}
export async function getMarketCandles(input,range="90d"){
 const symbol=ticker(input);
 const days=range==="30d"?30:range==="1y"?365:range==="90d"?90:null;
 if(!days)throw Object.assign(new Error("Choose a 30d, 90d or 1y chart range."),{status:400});
 const key=apiKey(),cacheKey=symbol+":"+range,cached=candleCache.get(cacheKey);
 if(cached&&cached.expires>Date.now())return {...cached.value,cache:"hit"};
 const to=Math.floor(Date.now()/1000),from=to-days*86400;
 const url=new URL(BASE+"/stock/candle");
 url.searchParams.set("symbol",symbol);url.searchParams.set("resolution","D");url.searchParams.set("from",String(from));url.searchParams.set("to",String(to));
 const data=await getJson(url,key);
 if(data.s!=="ok"||!Array.isArray(data.t)||!Array.isArray(data.c)||data.t.length!==data.c.length||data.t.length<2||data.t.length>400||!data.t.every(validNumber)||!data.c.every(x=>validNumber(x)&&x>0))throw Object.assign(new Error("Historical candles are unavailable for this ticker or API plan."),{status:404});
 const candles=data.t.map((time,index)=>({time:new Date(time*1000).toISOString().slice(0,10),close:data.c[index],open:validNumber(data.o?.[index])?data.o[index]:null,high:validNumber(data.h?.[index])?data.h[index]:null,low:validNumber(data.l?.[index])?data.l[index]:null,volume:validNumber(data.v?.[index])?data.v[index]:null}));
 const result={symbol,range,resolution:"1 day",candles,provider:"Finnhub",retrievedAt:new Date().toISOString()};
 candleCache.set(cacheKey,{value:result,expires:Date.now()+5*60*1000});
 if(candleCache.size>100)candleCache.delete(candleCache.keys().next().value);
 return {...result,cache:"miss"};
}
