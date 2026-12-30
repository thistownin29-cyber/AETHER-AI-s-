import test from "node:test";
import assert from "node:assert/strict";
import {createAetherCoreClient} from "../src/aether-core-client.js";

const settings={
 AETHER_MODEL_BASE_URL:"https://api.cloudflare.com/client/v4/accounts/account123/ai/v1",
 AETHER_MODEL_CATALOG_URL:"https://api.cloudflare.com/client/v4/accounts/account123/ai/models/search?task=Text%20Generation",
 AETHER_MODEL_API_KEY:"test-cloudflare-token",
 AETHER_MODEL_NAME:"@cf/google/gemma-4-26b-a4b-it",
 AETHER_MODEL_TIMEOUT_MS:60000
};
const catalog={success:true,result:[
 {model_id:"@cf/google/gemma-4-26b-a4b-it",name:"Gemma 4 26B"},
 {model_id:"@cf/meta/llama-3.2-3b-instruct",name:"Llama 3.2 3B"}
]};

test("probes the separate Cloudflare model catalog with bearer authentication",async()=>{
 let observed;
 const client=createAetherCoreClient(settings,async(url,options)=>{
  observed={url,authorization:options.headers.Authorization};
  return new Response(JSON.stringify(catalog),{status:200,headers:{"Content-Type":"application/json"}});
 });
 const status=await client.probe();
 assert.equal(status.reachable,true);
 assert.equal(observed.url,settings.AETHER_MODEL_CATALOG_URL);
 assert.equal(observed.authorization,"Bearer test-cloudflare-token");
});

test("lists Cloudflare model IDs from the exact configured catalog URL",async()=>{
 let observed;
 const client=createAetherCoreClient(settings,async url=>{
  observed=url;
  return new Response(JSON.stringify(catalog),{status:200});
 });
 const models=await client.listModels();
 assert.equal(observed,settings.AETHER_MODEL_CATALOG_URL);
 assert.deepEqual(models.map(model=>model.id),[
  "@cf/google/gemma-4-26b-a4b-it",
  "@cf/meta/llama-3.2-3b-instruct"
]);
});

test("sends AETHER chat completions to Cloudflare's compatible endpoint",async()=>{
 let observed;
 const client=createAetherCoreClient(settings,async(url,options)=>{
  observed={url,options,body:JSON.parse(options.body)};
  return new Response(JSON.stringify({choices:[{message:{content:"AETHER is online."}}]}),{status:200,headers:{"Content-Type":"application/json"}});
 });
 const answer=await client.request([{role:"user",content:"Hello"}]);
 assert.equal(answer,"AETHER is online.");
 assert.equal(observed.url,"https://api.cloudflare.com/client/v4/accounts/account123/ai/v1/chat/completions");
 assert.equal(observed.options.headers.Authorization,"Bearer test-cloudflare-token");
 assert.equal(observed.body.model,settings.AETHER_MODEL_NAME);
 assert.equal(observed.body.stream,false);
 assert.equal(observed.body.messages.at(-1).content,"Hello");
});

test("uses a disclosed compatible default but preserves explicit retired selections",async()=>{
 const retired="@cf/qwen/qwen3-30b-a3b-fp8";
 const calls=[];
 const client=createAetherCoreClient({...settings,AETHER_MODEL_NAME:retired},async(url,options)=>{
  calls.push(JSON.parse(options.body));
  return new Response(JSON.stringify({choices:[{message:{content:"AETHER is online."}}]}),{status:200,headers:{"Content-Type":"application/json"}});
 });
 const status=client.status();
 assert.equal(status.configuredModel,retired);
 assert.equal(status.model,settings.AETHER_MODEL_NAME);
 assert.deepEqual(status.modelFallback,{from:retired,to:settings.AETHER_MODEL_NAME,reason:"retired_2026-11-20"});
 await client.request([{role:"user",content:"Use the default"}]);
 assert.equal(calls[0].model,settings.AETHER_MODEL_NAME);
 await client.request([{role:"user",content:"Use this exact selection"}],retired);
 assert.equal(calls[1].model,retired);
});

test("reports a missing Core endpoint as actionable free local setup",async()=>{
 const client=createAetherCoreClient({AETHER_MODEL_NAME:"test-model"},async()=>{throw new Error("Network must not be used without an endpoint");});
 assert.equal(client.status().setupRequired,true);
 assert.equal((await client.probe()).reason,"not_configured");
 await assert.rejects(client.request([{role:"user",content:"Hello"}]),error=>error.code==="AETHER_CORE_NOT_CONFIGURED"&&/Ollama or vLLM/.test(error.message));
});

test("distinguishes an unreachable configured host from missing setup",async()=>{
 const client=createAetherCoreClient({...settings,AETHER_MODEL_CATALOG_URL:undefined},async()=>{throw new Error("test network failure");});
 assert.equal(client.status().setupRequired,false);
 assert.equal((await client.probe()).reason,"host_unreachable");
 await assert.rejects(client.request([{role:"user",content:"Hello"}]),error=>error.code==="AETHER_CORE_UNREACHABLE"&&/running/.test(error.message));
});
