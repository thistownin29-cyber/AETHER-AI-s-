import test from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV="test";
process.env.DATABASE_URL="postgresql://aether:test@127.0.0.1:5432/aether_test";
process.env.JWT_SECRET="test-only-secret-that-is-at-least-32-characters";
process.env.JWT_ISSUER="https://aether.test";
process.env.JWT_AUDIENCE="aether-test";
process.env.APP_ORIGIN="http://localhost:3000";
process.env.AETHER_MODEL_BASE_URL="http://127.0.0.1:11434/v1";
process.env.AETHER_MODEL_NAME="gemma4:e2b";
process.env.AETHER_MODEL_API_KEY="";

const {probeAetherCore,requestAetherCore}=await import("./aether-core.js");

test("AETHER Core reports a configured but unreachable host honestly",async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>{throw new Error("offline");};
 try{
  const status=await probeAetherCore();
  assert.equal(status.configured,true);
  assert.equal(status.reachable,false);
  assert.equal(status.reason,"host_unreachable");
  assert.equal(JSON.stringify(status).includes("127.0.0.1"),false);
 }finally{globalThis.fetch=original;}
});

test("AETHER Core probes the OpenAI-compatible model catalog without exposing credentials",async()=>{
 const original=globalThis.fetch;
 let requestUrl="",requestHeaders={};
 globalThis.fetch=async(url,options={})=>{
  requestUrl=String(url);requestHeaders=options.headers||{};
  return new Response(JSON.stringify({object:"list",data:[{id:"gemma4:e2b"}]}),{status:200,headers:{"content-type":"application/json"}});
 };
 try{
  const status=await probeAetherCore();
  assert.equal(requestUrl,"http://127.0.0.1:11434/v1/models");
  assert.equal(status.reachable,true);
  assert.equal(status.reason,null);
  assert.equal("AETHER_MODEL_API_KEY" in status,false);
  assert.equal("baseUrl" in status,false);
  assert.deepEqual(requestHeaders,{});
 }finally{globalThis.fetch=original;}
});

test("AETHER Core sends chat requests to its configured native model endpoint",async()=>{
 const original=globalThis.fetch;
 let requestUrl="",payload=null;
 globalThis.fetch=async(url,options={})=>{
  requestUrl=String(url);payload=JSON.parse(options.body);
  return new Response(JSON.stringify({choices:[{message:{content:"AETHER native response"}}]}),{status:200,headers:{"content-type":"application/json"}});
 };
 try{
  const answer=await requestAetherCore([{role:"user",content:"Hello"}]);
  assert.equal(requestUrl,"http://127.0.0.1:11434/v1/chat/completions");
  assert.equal(payload.model,"gemma4:e2b");
  assert.equal(payload.stream,false);
  assert.equal(answer,"AETHER native response");
 }finally{globalThis.fetch=original;}
});
