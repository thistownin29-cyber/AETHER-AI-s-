import test,{after} from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";

let redirectCatalog=false;
let redirectHits=0;
let largeCatalog=false;
let chatStatus=200;
let chatPayload={choices:[{message:{content:"AETHER_READY"}}]};
let lastChatRequest=null;
const server=createServer(async(req,res)=>{
 if(req.url==="/v1/models"){
  if(largeCatalog){
   res.writeHead(200,{"Content-Type":"application/json"});
   res.end(JSON.stringify({data:[{id:"test-model"}],padding:"x".repeat(1_050_000)}));
   return;
  }
  if(redirectCatalog){
   res.writeHead(302,{Location:"/capture-redirect"});
   res.end();
   return;
  }
  res.writeHead(200,{"Content-Type":"application/json"});
  res.end(JSON.stringify({data:[{id:"test-model"},{id:"test-model"},{id:"coding-model"}]}));
  return;
 }
 if(req.url==="/capture-redirect"){
  redirectHits++;
  res.writeHead(200,{"Content-Type":"application/json"});
  res.end(JSON.stringify({data:[]}));
  return;
 }
 if(req.url==="/v1/chat/completions"&&req.method==="POST"){
  const chunks=[];
  for await(const chunk of req)chunks.push(chunk);
  lastChatRequest={authorization:req.headers.authorization,body:JSON.parse(Buffer.concat(chunks).toString("utf8"))};
  res.writeHead(chatStatus,{"Content-Type":"application/json"});
  res.end(JSON.stringify(chatPayload));
  return;
 }
 res.writeHead(404);
 res.end();
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const {port}=server.address();
const client=(await import("../src/aether-core-client.js")).createAetherCoreClient({
 AETHER_MODEL_BASE_URL:"http://127.0.0.1:"+port+"/v1",
 AETHER_MODEL_API_KEY:"test-only-inference-token",
 AETHER_MODEL_NAME:"test-model",
 AETHER_MODEL_TIMEOUT_MS:5000
});
after(()=>new Promise(resolve=>server.close(resolve)));

test("probes the configured local inference host and discovers its model catalog",async()=>{
 const status=await client.probe();
 assert.equal(status.configured,true);
 assert.equal(status.reachable,true);
 assert.equal(status.reason,null);
 const models=await client.listModels();
 assert.deepEqual(models.map(item=>item.id),["coding-model","test-model"]);
});

test("sends the server-managed bearer token and the requested model to inference",async()=>{
 const answer=await client.request([{role:"user",content:"Say hello."}],"test-model");
 assert.equal(answer,"AETHER_READY");
 assert.equal(lastChatRequest.authorization,"Bearer test-only-inference-token");
 assert.equal(lastChatRequest.body.model,"test-model");
 assert.equal(lastChatRequest.body.stream,false);
 assert.equal(lastChatRequest.body.messages.at(-1).content,"Say hello.");
});

test("runs the real generation smoke check against the local mock inference host",async()=>{
 const result=await client.test();
 assert.equal(result.ok,true);
 assert.equal(result.model,"test-model");
 assert.ok(result.latencyMs>=0);
});

test("does not follow model-catalog redirects",async()=>{
 redirectCatalog=true;
 redirectHits=0;
 const status=await client.probe();
 assert.equal(status.reachable,false);
 assert.equal(status.reason,"host_unreachable");
 assert.equal(redirectHits,0);
 redirectCatalog=false;
});

test("maps model-host rate limits to HTTP 429",async()=>{
 chatStatus=429;
 chatPayload={error:{message:"slow down"}};
 await assert.rejects(
  client.request([{role:"user",content:"Try again."}],"test-model"),
  error=>error.status===429
 );
 chatStatus=200;
 chatPayload={choices:[{message:{content:"AETHER_READY"}}]};
});

test("preserves a retired-model response for actionable audit diagnostics",async()=>{
 chatStatus=410;
 chatPayload={errors:[{code:5028,message:"Model deprecated"}]};
 await assert.rejects(
  client.request([{role:"user",content:"Try again."}],"test-model"),
  error=>{
   assert.equal(error.status,502);
   assert.equal(error.code,"AETHER_CORE_MODEL_UNAVAILABLE");
   assert.equal(error.upstreamStatus,410);
   assert.match(error.message,/5028/);
   assert.match(error.message,/AETHER_MODEL_NAME/);
   return true;
  }
 );
 chatStatus=200;
 chatPayload={choices:[{message:{content:"AETHER_READY"}}]};
});

test("rejects empty model responses instead of reporting success",async()=>{
 chatPayload={choices:[{message:{content:"   "}}]};
 await assert.rejects(
  client.request([{role:"user",content:"Reply."}],"test-model"),
  error=>error.status===502
 );
 chatPayload={choices:[{message:{content:"AETHER_READY"}}]};
});

test("rejects oversized model catalog responses before parsing them",async()=>{
 largeCatalog=true;
 await assert.rejects(client.listModels(),error=>error.status===502&&/larger than the allowed limit/i.test(error.message));
 largeCatalog=false;
});

test("rejects oversized generated response bodies",async()=>{
 chatPayload={choices:[{message:{content:"x".repeat(4_100_000)}}]};
 await assert.rejects(client.request([{role:"user",content:"Reply."}],"test-model"),error=>error.status===502&&/larger than the allowed limit/i.test(error.message));
 chatPayload={choices:[{message:{content:"AETHER_READY"}}]};
});
