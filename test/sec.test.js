import test from "node:test";
import assert from "node:assert/strict";
import {getSecCompanyOverview,normalizeRecentFilings,secProviderStatus} from "../src/sec.js";

test("normalizes SEC filing rows and rejects unsafe document paths",()=>{
 const rows=normalizeRecentFilings({
  form:["10-K","8-K","10-Q"],
  accessionNumber:["0000320193-25-000079","0000320193-25-000080","0000320193-25-000081"],
  filingDate:["2025-11-01","2025-11-02","invalid"],
  primaryDocument:["aapl-20250927.htm","../bad.htm","aapl-20250628.htm"],
  primaryDocDescription:["Annual report","Unsafe path","Quarterly report"]
 },"0000320193",10);
 assert.equal(rows.length,1);
 assert.equal(rows[0].form,"10-K");
 assert.equal(rows[0].filedAt,"2025-11-01");
 assert.equal(rows[0].url,"https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/aapl-20250927.htm");
});

test("reports SEC adapter as unconfigured without a contact user agent",()=>{
 const previous=process.env.SEC_USER_AGENT;
 delete process.env.SEC_USER_AGENT;
 try{
  assert.equal(secProviderStatus().configured,false);
 }finally{
  if(previous===undefined)delete process.env.SEC_USER_AGENT;else process.env.SEC_USER_AGENT=previous;
 }
});

test("retrieves company filings from official SEC endpoints and caches submissions",async t=>{
 const previous=process.env.SEC_USER_AGENT;
 process.env.SEC_USER_AGENT="AETHER AI contact research@example.org";
 const calls=[];
 t.mock.method(globalThis,"fetch",async(url,options)=>{
  calls.push({url:String(url),userAgent:options.headers["User-Agent"]});
  if(String(url).includes("company_tickers.json"))return new Response(JSON.stringify({"0":{"cik_str":320193,"ticker":"AAPL","title":"Apple Inc."}}),{status:200,headers:{"Content-Type":"application/json"}});
  if(String(url).includes("CIK0000320193.json"))return new Response(JSON.stringify({
   name:"Apple Inc.",exchanges:["Nasdaq"],
   filings:{recent:{form:["10-K","10-Q"],accessionNumber:["0000320193-25-000079","0000320193-25-000080"],filingDate:["2025-11-01","2025-08-01"],primaryDocument:["aapl-20250927.htm","aapl-20250628.htm"],primaryDocDescription:["Annual report","Quarterly report"]}}
  }),{status:200,headers:{"Content-Type":"application/json"}});
  throw new Error("Unexpected SEC URL "+url);
 });
 try{
  const first=await getSecCompanyOverview("aapl");
  const second=await getSecCompanyOverview("AAPL");
  assert.equal(first.company.name,"Apple Inc.");
  assert.equal(first.company.cik,"0000320193");
  assert.equal(first.filings.length,2);
  assert.equal(first.filings[0].form,"10-K");
  assert.equal(second.cache,"hit");
  assert.equal(calls.length,2);
  assert.ok(calls.every(call=>call.userAgent==="AETHER AI contact research@example.org"));
 }finally{
  if(previous===undefined)delete process.env.SEC_USER_AGENT;else process.env.SEC_USER_AGENT=previous;
 }
});

test("requires a configured SEC contact and validates ticker input",async()=>{
 const previous=process.env.SEC_USER_AGENT;
 delete process.env.SEC_USER_AGENT;
 try{
  await assert.rejects(getSecCompanyOverview("AAPL"),{status:503});
  await assert.rejects(getSecCompanyOverview("AAPL/.."),{status:400});
 }finally{
  if(previous===undefined)delete process.env.SEC_USER_AGENT;else process.env.SEC_USER_AGENT=previous;
 }
});
