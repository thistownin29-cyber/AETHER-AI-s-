import test,{after} from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env,{
 NODE_ENV:"test",
 DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",
 JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",
 APP_ORIGIN:"http://127.0.0.1:3000",
 CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64),
 AETHER_MODEL_BASE_URL:"https://models.example/v1",
 AETHER_MODEL_NAME:"core-test-model",
 AETHER_NEMOTRON_MODEL_NAME:"",
 ADNYEUS_SITE_URL:"http://127.0.0.1:17843/v1",
 ADNYEUS_SITE_KEY:"a".repeat(64)
});

let fetchImpl=async()=>{throw new Error("fetch was not configured");};
globalThis.fetch=(...args)=>fetchImpl(...args);
const {ADNYEUS_MODEL,isSafeAdnyeusSiteUrl,listAdnyeusModels,probeAdnyeusSite,requestAdnyeusBridge}=await import("../src/adnyeus.js");
const {generateReply,listModels,providerInfo}=await import("../src/providers.js");
const {pool}=await import("../src/db.js");
after(()=>pool.end());

const key="a".repeat(64),url="http://127.0.0.1:17843/v1";
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
const answer=()=>json({choices:[{message:{content:"Adnyeus reply"}}]});

test("the Adnyeus site URL is loopback-only and includes the documented /v1 path",()=>{
 assert.equal(isSafeAdnyeusSiteUrl(url),true);
 assert.equal(isSafeAdnyeusSiteUrl(url+"/"),true);
 for(const value of ["http://127.0.0.1:17843","https://127.0.0.1:17843/v1","http://example.com:17843/v1","http://127.0.0.1:17843/v1/chat","http://user@127.0.0.1:17843/v1","http://127.0.0.1:17843/v1?x=1"])assert.equal(isSafeAdnyeusSiteUrl(value),false,value);
});

test("the bridge sends only compatible user/assistant text with the fixed model",async()=>{
 const calls=[];
 const text=await requestAdnyeusBridge({url,apiKey:key,messages:[
  {role:"system",content:"Do not forward this context"},
  {role:"user",content:"Hello"},
  {role:"assistant",content:"Hi"},
  {role:"user",content:"How are you?"}
 ],fetchImpl:async(target,options)=>{calls.push({target:String(target),options});return answer();}});
 assert.equal(text,"Adnyeus reply");
 assert.equal(calls[0].target,url+"/chat/completions");
 assert.equal(calls[0].options.method,"POST");
 assert.equal(calls[0].options.headers.Authorization,"Bearer "+key);
 const body=JSON.parse(calls[0].options.body);
 assert.equal(body.model,"adnyeus");
 assert.equal(body.max_tokens,256);
 assert.deepEqual(body.messages,[{role:"user",content:"Hello"},{role:"assistant",content:"Hi"},{role:"user",content:"How are you?"}]);
 assert.equal(body.temperature,undefined);
 assert.equal(body.stream,undefined);
 assert.equal(body.tools,undefined);
 assert.doesNotMatch(calls[0].options.body,/Do not forward/);
});

test("the model probe uses /v1/models but exposes only the fixed bridge model",async()=>{
 const calls=[];
 const probe=await probeAdnyeusSite({url,apiKey:key,fetchImpl:async(target,options)=>{calls.push({target:String(target),options});return json({data:[{id:"engine-model"}]});}});
 assert.equal(calls[0].target,url+"/models");
 assert.equal(calls[0].options.method,"GET");
 assert.equal(probe.connected,true);
 assert.equal(probe.modelCount,1);
 const models=await listAdnyeusModels({url,apiKey:key,fetchImpl:async()=>json({data:[]})});
 assert.deepEqual(models,[{id:ADNYEUS_MODEL,name:"Adnyeus local text bridge",contextLength:null}]);
});

test("invalid bridge requests fail before network access",async()=>{
 let called=false;
 const fetchImpl=async()=>{called=true;return answer();};
 const invalid=[
  {url:"http://example.com:17843/v1",apiKey:key,messages:[{role:"user",content:"Hello"}],fetchImpl},
  {url,apiKey:"short",messages:[{role:"user",content:"Hello"}],fetchImpl},
  {url,apiKey:key,messages:[{role:"system",content:"system only"}],fetchImpl},
  {url,apiKey:key,messages:[{role:"user",content:"Hello"},{role:"assistant",content:"Hi"}],fetchImpl},
  {url,apiKey:key,messages:[{role:"user",content:"x".repeat(3001)}],fetchImpl},
  {url,apiKey:key,messages:[{role:"user",content:"Hello"}],maxTokens:513,fetchImpl},
  {url,apiKey:key,model:"other",messages:[{role:"user",content:"Hello"}],fetchImpl}
 ];
 for(const options of invalid)await assert.rejects(requestAdnyeusBridge(options),error=>error.status===400);
 assert.equal(called,false);
});

test("upstream Adnyeus errors are mapped without exposing the bridge key",async()=>{
 for(const [status,code] of [[401,"ADNYEUS_AUTH_FAILED"],[429,"ADNYEUS_RATE_LIMITED"],[503,"ADNYEUS_BUSY"],[504,"ADNYEUS_TIMEOUT"]]){
  await assert.rejects(requestAdnyeusBridge({url,apiKey:key,messages:[{role:"user",content:"Hello"}],fetchImpl:async()=>json({error:"private upstream detail"},status)}),error=>error.code===code&&!error.message.includes(key));
 }
});

test("bridge timeouts have a distinct safe error",async()=>{
 const timeout=new Error("timeout");timeout.name="TimeoutError";
 await assert.rejects(requestAdnyeusBridge({url,apiKey:key,messages:[{role:"user",content:"Hello"}],fetchImpl:async()=>{throw timeout;}}),error=>error.code==="ADNYEUS_TIMEOUT"&&error.status===504);
});

test("AETHER generates through Adnyeus and lists its fixed model",async()=>{
 const calls=[];
 fetchImpl=async(target,options)=>{calls.push({target:String(target),options});return answer();};
 const result=await generateReply("test-user","adnyeus",undefined,[{role:"system",content:"Private AETHER context"},{role:"user",content:"Hello"}],"general",{maxTokens:512});
 assert.equal(result.provider,"adnyeus");
 assert.equal(result.model,"adnyeus");
 assert.equal(result.text,"Adnyeus reply");
 const body=JSON.parse(calls[0].options.body);
 assert.equal(body.model,"adnyeus");
 assert.equal(body.max_tokens,512);
 assert.deepEqual(body.messages,[{role:"user",content:"Hello"}]);
 assert.ok(providerInfo.some(provider=>provider.id==="adnyeus"&&provider.serverManaged));

 fetchImpl=async()=>json({data:[]});
 const res={statusCode:200,status(code){this.statusCode=code;return this;},json(payload){this.payload=payload;return this;}};
 await listModels({query:{provider:"adnyeus"},user:{id:"test-user"}},res);
 assert.equal(res.statusCode,200);
 assert.equal(res.payload.provider,"adnyeus");
 assert.equal(res.payload.models[0].id,"adnyeus");
});
