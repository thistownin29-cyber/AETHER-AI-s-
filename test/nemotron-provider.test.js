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
 AETHER_NEMOTRON_MODEL_NAME:""
});

let fetchImpl=async()=>{throw new Error("fetch was not configured");};
globalThis.fetch=(...args)=>fetchImpl(...args);
const {generateReply,listModels,requestProvider,providerInfo}=await import("../src/providers.js");
const {pool}=await import("../src/db.js");
const {ratesForProvider}=await import("../src/usage.js");
after(()=>pool.end());

const messages=[{role:"user",content:"Hello"}];
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
const reply=()=>json({choices:[{message:{content:"Nemotron reply"}}]});

test("Nemotron is an explicit AETHER Core model selection, not an Auto fallback",async()=>{
 const calls=[];
 fetchImpl=async(url,options)=>{calls.push({url:String(url),options});return reply();};
 const result=await generateReply("test-user","nemotron","nvidia/nemotron-3-ultra-550b-a55b",messages);
 assert.equal(result.provider,"nemotron");
 assert.equal(result.model,"nvidia/nemotron-3-ultra-550b-a55b");
 assert.equal(result.text,"Nemotron reply");
 assert.equal(calls[0].url,"https://models.example/v1/chat/completions");
 assert.equal(JSON.parse(calls[0].options.body).model,"nvidia/nemotron-3-ultra-550b-a55b");
 assert.ok(providerInfo.some(provider=>provider.id==="nemotron"&&provider.isNative));

 const automatic=await generateReply("test-user","auto",undefined,messages);
 assert.equal(automatic.provider,"aether");
 assert.equal(JSON.parse(calls[1].options.body).model,"core-test-model");
});

test("Nemotron requires an explicit model when no server default is configured",async()=>{
 let called=false;
 fetchImpl=async()=>{called=true;return reply();};
 await assert.rejects(generateReply("test-user","nemotron",undefined,messages),error=>error.code==="NEMOTRON_MODEL_REQUIRED"&&error.status===400);
 assert.equal(called,false);
});

test("the Nemotron catalog route preserves its label and returns live model IDs",async()=>{
 const calls=[];
 fetchImpl=async(url,options)=>{calls.push({url:String(url),options});return json({data:[{id:"core-test-model",name:"Unrelated Core model"},{id:"nvidia/nemotron-3-ultra-550b-a55b",name:"Nemotron 3 Ultra"}]});};
 const res={statusCode:200,status(code){this.statusCode=code;return this;},json(payload){this.payload=payload;return this;}};
 await listModels({query:{provider:"nemotron"},user:{id:"test-user"}},res);
 assert.equal(res.statusCode,200);
 assert.equal(res.payload.provider,"nemotron");
 assert.equal(res.payload.defaultModel,null);
 assert.equal(res.payload.models.length,1);
 assert.equal(res.payload.models[0].id,"nvidia/nemotron-3-ultra-550b-a55b");
 assert.ok(calls.every(call=>call.options.method===undefined||call.options.method==="GET"));
});

test("Nemotron uses AETHER Core usage rates instead of bypassing cost controls",()=>{
 const rates={aether:{inputPerMillion:2,outputPerMillion:8}};
 assert.deepEqual(ratesForProvider(rates,"nemotron"),rates.aether);
});

test("ARTEX direct provider requests are refused before network access",async()=>{
 let called=false;
 fetchImpl=async()=>{called=true;return reply();};
 for(const provider of ["artex"])await assert.rejects(requestProvider(provider,"unused","model",messages),error=>error.status===400&&/GENERAL_AI_DISABLED/.test(error.code));
 await assert.rejects(requestProvider("__proto__","unused","model",messages),error=>error.status===400);
 assert.equal(called,false);
});
