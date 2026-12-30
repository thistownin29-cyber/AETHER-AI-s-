import test,{after} from "node:test";
import assert from "node:assert/strict";

const retired="@cf/qwen/qwen3-30b-a3b-fp8";
const compatible="@cf/google/gemma-4-26b-a4b-it";
Object.assign(process.env,{
 NODE_ENV:"test",
 DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",
 JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",
 APP_ORIGIN:"http://127.0.0.1:3000",
 CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64),
 AETHER_MODEL_BASE_URL:"https://models.example/v1",
 AETHER_MODEL_NAME:retired
});

const calls=[];
globalThis.fetch=async(url,options)=>{
 calls.push(JSON.parse(options.body));
 return new Response(JSON.stringify({choices:[{message:{content:"default-ok"}}]}),{status:200,headers:{"Content-Type":"application/json"}});
};
const {generateReply,providerInfo}=await import("../src/providers.js");
const {aetherCoreStatus}=await import("../src/aether-core.js");
const {pool}=await import("../src/db.js");
after(()=>pool.end());

test("provider default uses the disclosed compatible model without remapping explicit selections",async()=>{
 const automatic=await generateReply("test-user","auto",undefined,[{role:"user",content:"Hello"}]);
 assert.equal(automatic.model,compatible);
 assert.equal(calls[0].model,compatible);
 assert.equal(providerInfo.find(item=>item.id==="aether").defaultModel,compatible);
 const status=aetherCoreStatus();
 assert.equal(status.configuredModel,retired);
 assert.equal(status.model,compatible);
 assert.deepEqual(status.modelFallback,{from:retired,to:compatible,reason:"retired_2026-11-20"});
 const explicit=await generateReply("test-user","aether",retired,[{role:"user",content:"Hello"}]);
 assert.equal(explicit.model,retired);
 assert.equal(calls[1].model,retired);
});
