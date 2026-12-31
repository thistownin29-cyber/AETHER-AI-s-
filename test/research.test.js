import test from "node:test";
import assert from "node:assert/strict";
import {normalizeResearchResults,deduplicateResearchResults,researchProviderStatus,shouldSearchResearch,searchResearch,validateResearchCitations} from "../src/research.js";

test("normalizes safe HTTPS results and drops unsafe or incomplete entries",()=>{
 const rows=normalizeResearchResults([
  {title:"Example",url:"https://example.com/story#section",description:"  Useful\n result  ",published_date:"2026-12-25"},
  {title:"Insecure",url:"http://example.com",description:"No"},
  {title:"Credentials",url:"https://user:pass@example.com",description:"No"},
  {title:"Missing snippet",url:"https://example.org"}
 ],"brave");
 assert.equal(rows.length,1);
 assert.equal(rows[0].url,"https://example.com/story");
 assert.equal(rows[0].provider,"brave");
 assert.equal(rows[0].snippet,"Useful result");
 assert.equal(rows[0].publishedAt,"2026-12-25");
});

test("deduplicates canonical URL strings and enforces result limit",()=>{
 const rows=[1,2,3].map(n=>({title:String(n),url:"https://example.com/"+(n===2?"1":n),snippet:"text"}));
 assert.deepEqual(deduplicateResearchResults(rows,1).map(x=>x.title),["1"]);
 assert.deepEqual(deduplicateResearchResults(rows,8).map(x=>x.title),["1","3"]);
});

test("reports provider configuration without exposing API keys",()=>{
 const status=researchProviderStatus();
 assert.equal(status.providers.length,6);
 assert.equal(status.providers.find(p=>p.id==="openalex").configured,true);
 assert.equal(status.providers.find(p=>p.id==="github").configured,true);
 assert.equal(status.providers.find(p=>p.id==="openalex").configured,true);
 assert.equal(status.providers.find(p=>p.id==="github").configured,true);
 assert.equal(status.providers.find(p=>p.id==="wikipedia").configured,true);
 assert.ok(status.providers.every(p=>typeof p.configured==="boolean"));
 assert.ok(!JSON.stringify(status).includes("API_KEY"));
});

test("only invokes automatic web research for explicit current/source-oriented intent",()=>{
 assert.equal(shouldSearchResearch("Search the web for the latest SEC filing"),true);
 assert.equal(shouldSearchResearch("Find sources and cite the current API documentation"),true);
 assert.equal(shouldSearchResearch("Explain what a JavaScript closure is"),false);
 assert.equal(shouldSearchResearch("Write a short poem about winter"),false);
 assert.equal(shouldSearchResearch("Find academic papers about model alignment"),true);
 assert.equal(shouldSearchResearch("Find GitHub repositories for a database tool"),true);
});

test("uses the no-key Wikipedia provider for a basic research fallback",async t=>{
 const keys=["BRAVE_SEARCH_API_KEY","TAVILY_API_KEY","EXA_API_KEY"];
 const previous=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
 for(const key of keys)delete process.env[key];
 t.mock.method(globalThis,"fetch",async(url,options)=>new Response(JSON.stringify({query:{search:[{title:"AETHER research",pageid:123,snippet:"A public reference result."}]}}),{status:200,headers:{"Content-Type":"application/json"}}));
 try{
  const result=await searchResearch({query:"AETHER research"});
  assert.deepEqual(result.providersUsed,["wikipedia"]);
  assert.equal(result.results[0].title,"AETHER research");
  assert.equal(result.results[0].url,"https://en.wikipedia.org/?curid=123");
 }finally{
  for(const key of keys){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}
 }
});

test("merges results from multiple configured providers",async t=>{
 const keys=["BRAVE_SEARCH_API_KEY","TAVILY_API_KEY","EXA_API_KEY"];
 const previous=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
 process.env.BRAVE_SEARCH_API_KEY="test-brave-key";
 process.env.TAVILY_API_KEY="test-tavily-key";
 delete process.env.EXA_API_KEY;
 t.mock.method(globalThis,"fetch",async(url,options)=>{
  const target=String(url);
  if(target.includes("api.search.brave.com"))return new Response(JSON.stringify({web:{results:[{title:"Brave source",url:"https://brave.example/story",description:"Brave snippet"}]}}),{status:200,headers:{"Content-Type":"application/json"}});
  if(target.includes("api.tavily.com"))return new Response(JSON.stringify({results:[{title:"Tavily source",url:"https://tavily.example/story",content:"Tavily snippet"}]}),{status:200,headers:{"Content-Type":"application/json"}});
  throw new Error("Unexpected search endpoint");
 });
 try{
  const result=await searchResearch({query:"provider integration test",count:4,providers:["brave","tavily"]});
  assert.deepEqual(result.providersUsed,["brave","tavily"]);
  assert.deepEqual(result.results.map(item=>item.provider),["brave","tavily"]);
  assert.equal(result.results[1].snippet,"Tavily snippet");
 }finally{
  for(const key of keys){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}
 }
});

test("routes academic queries to OpenAlex without a provider key",async t=>{
 const keys=["BRAVE_SEARCH_API_KEY","TAVILY_API_KEY","EXA_API_KEY"];
 const previous=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
 for(const key of keys)delete process.env[key];
 t.mock.method(globalThis,"fetch",async url=>{
  const target=String(url);
  if(target.includes("api.openalex.org"))return new Response(JSON.stringify({results:[{id:"https://openalex.org/W123",title:"A study of AI systems",publication_year:2025,primary_location:{source:{display_name:"Journal of AI"}}}]}),{status:200,headers:{"Content-Type":"application/json"}});
  if(target.includes("en.wikipedia.org"))return new Response(JSON.stringify({query:{search:[]}}),{status:200,headers:{"Content-Type":"application/json"}});
  throw new Error("Unexpected research endpoint");
 });
 try{
  const result=await searchResearch({query:"Find academic papers about AI systems"});
  assert.ok(result.providersUsed.includes("openalex"));
  assert.ok(result.results.some(item=>item.provider==="openalex"&&item.title==="A study of AI systems"));
 }finally{
  for(const key of keys){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}
 }
});

test("routes software repository discovery to GitHub without a provider key",async t=>{
 const keys=["BRAVE_SEARCH_API_KEY","TAVILY_API_KEY","EXA_API_KEY"];
 const previous=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
 for(const key of keys)delete process.env[key];
 t.mock.method(globalThis,"fetch",async url=>{
  const target=String(url);
  if(target.includes("api.github.com"))return new Response(JSON.stringify({items:[{full_name:"example/awesome-tool",html_url:"https://github.com/example/awesome-tool",description:"A useful developer tool",stargazers_count:321,updated_at:"2026-12-20T00:00:00Z"}]}),{status:200,headers:{"Content-Type":"application/json"}});
  if(target.includes("en.wikipedia.org"))return new Response(JSON.stringify({query:{search:[]}}),{status:200,headers:{"Content-Type":"application/json"}});
  throw new Error("Unexpected research endpoint");
 });
 try{
  const result=await searchResearch({query:"Find GitHub repositories for a useful developer tool"});
  assert.ok(result.providersUsed.includes("github"));
  assert.ok(result.results.some(item=>item.provider==="github"&&item.title==="example/awesome-tool"));
 }finally{
  for(const key of keys){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}
 }
});

test("keeps free sources when a configured search provider fails",async t=>{
 const previous=process.env.BRAVE_SEARCH_API_KEY;
 process.env.BRAVE_SEARCH_API_KEY="test-brave-key";
 t.mock.method(globalThis,"fetch",async url=>{
  const target=String(url);
  if(target.includes("api.search.brave.com"))return new Response(JSON.stringify({error:"rate limited"}),{status:429,headers:{"Content-Type":"application/json"}});
  if(target.includes("en.wikipedia.org"))return new Response(JSON.stringify({query:{search:[{title:"Fallback article",pageid:456,snippet:"A usable public source."}]}}),{status:200,headers:{"Content-Type":"application/json"}});
  throw new Error("Unexpected research endpoint");
 });
 try{
  const result=await searchResearch({query:"basic reference lookup",providers:["brave","wikipedia"]});
  assert.ok(result.providersUsed.includes("wikipedia"));
  assert.equal(result.failures[0].provider,"brave");
  assert.equal(result.results[0].title,"Fallback article");
 }finally{
  if(previous===undefined)delete process.env.BRAVE_SEARCH_API_KEY;else process.env.BRAVE_SEARCH_API_KEY=previous;
 }
});

test("removes citation labels that do not exist in the retrieved source set",()=>{
 const checked=validateResearchCitations("Supported [S1], [S2] and fabricated [S9].",2);
 assert.equal(checked.text,"Supported [S1], [S2] and fabricated [unverified citation].");
 assert.deepEqual(checked.invalid,["[S9]"]);
 const empty=validateResearchCitations("No source [S1] was retrieved.",0);
 assert.equal(empty.text,"No source [unverified citation] was retrieved.");
});

test("does not send pure current quote and sports odds requests to generic research providers",()=>{
 assert.equal(shouldSearchResearch("What is the latest stock price of $TSLA?"),false);
 assert.equal(shouldSearchResearch("Show NBA odds and latest scores"),false);
 assert.equal(shouldSearchResearch("What is the current stock price?"),false);
});

test("still researches live market or sports questions when research is explicitly requested",()=>{
 assert.equal(shouldSearchResearch("Research the latest stock price of $TSLA and cite sources"),true);
 assert.equal(shouldSearchResearch("Search the web for current NBA odds and compare sources"),true);
});

test("routes latest news and version requests to research",()=>{
 assert.equal(shouldSearchResearch("Show the latest news about AI"),true);
 assert.equal(shouldSearchResearch("What is the latest version of Node.js?"),true);
});

test("bounds streamed research responses by bytes before reading the full body",async t=>{
 let reads=0,cancelled=false;
 const chunk=new TextEncoder().encode("🙂".repeat(300000));
 const response={
  headers:new Headers(),
  body:{getReader(){return {
   read:async()=>{reads++;return {done:false,value:chunk};},
   cancel:async()=>{cancelled=true;},
   releaseLock(){}
  };}},
  text:async()=>{throw new Error("The full response body should not be read.");}
 };
 t.mock.method(globalThis,"fetch",async()=>response);
 let error;
 try{await searchResearch({query:"bounded response test",providers:["wikipedia"]});}catch(caught){error=caught;}
 assert.ok(error,"Oversized response should fail");
 assert.match(error.details?.[0]?.message||error.message,/size limit/);
 assert.equal(reads,1,"The reader should stop at the first oversized chunk");
 assert.equal(cancelled,true,"The oversized stream should be cancelled");
});
