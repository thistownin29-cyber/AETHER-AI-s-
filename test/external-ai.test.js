import test from "node:test";
import assert from "node:assert/strict";
import {assertGeneralProviderAllowed,isSafeAdnyeusBridgeUrl,probeAdnyeusLocalBridge,externalAiIntegrationStatus} from "../src/external-ai.js";

test("ARTEX remains blocked while Nemotron and Adnyeus text providers are allowed",()=>{
 assert.equal(assertGeneralProviderAllowed("adnyeus"),"adnyeus");
 assert.throws(()=>assertGeneralProviderAllowed("artex"),error=>error.code==="ARTEX_GENERAL_AI_DISABLED"&&error.status===400);
 assert.equal(assertGeneralProviderAllowed("nemotron"),"nemotron");
});

test("Adnyeus bridge URLs are restricted to loopback HTTP base URLs",()=>{
 assert.equal(isSafeAdnyeusBridgeUrl("http://127.0.0.1:11434"),true);
 assert.equal(isSafeAdnyeusBridgeUrl("http://localhost:11434/"),true);
 assert.equal(isSafeAdnyeusBridgeUrl("http://[::1]:11434"),true);
 for(const value of ["https://127.0.0.1:11434","http://192.168.1.20:11434","http://user@127.0.0.1:11434","http://127.0.0.1:11434/api","http://127.0.0.1:11434/?x=1","not a url"])assert.equal(isSafeAdnyeusBridgeUrl(value),false,value);
});

test("the optional Adnyeus probe only reads the local Ollama model list",async()=>{
 const calls=[];
 const result=await probeAdnyeusLocalBridge({url:"http://127.0.0.1:11434",fetchImpl:async(url,options)=>{
  calls.push({url:String(url),options});
  return new Response(JSON.stringify({models:[{name:"llama3:latest"},{model:"qwen3:4b"}]}),{status:200,headers:{"Content-Type":"application/json"}});
 }});
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,"http://127.0.0.1:11434/api/tags");
 assert.equal(calls[0].options.method,"GET");
 assert.equal(calls[0].options.body,undefined);
 assert.equal(result.connected,true);
 assert.equal(result.mode,"read-only-local-engine-probe");
 assert.deepEqual(result.models,["llama3:latest","qwen3:4b"]);
 assert.match(result.notice,/does not verify or enable Adnyeus MCP/);
});

test("an unsafe or unreachable bridge fails before any prompt or action",async()=>{
 let called=false;
 await assert.rejects(probeAdnyeusLocalBridge({url:"http://example.com:11434",fetchImpl:async()=>{called=true;}}),error=>error.code==="ADNYEUS_BRIDGE_INVALID");
 assert.equal(called,false);
 await assert.rejects(probeAdnyeusLocalBridge({url:"http://127.0.0.1:11434",fetchImpl:async()=>{throw new Error("offline");}}),error=>error.code==="ADNYEUS_BRIDGE_UNREACHABLE"&&error.status===502);
});

test("the local probe rejects oversized responses before parsing them",async()=>{
 await assert.rejects(probeAdnyeusLocalBridge({url:"http://127.0.0.1:11434",fetchImpl:async()=>new Response("{}",{headers:{"content-length":"1000001"}})}),error=>error.code==="ADNYEUS_BRIDGE_RESPONSE_INVALID"&&error.status===502);
});

test("integration status does not claim a live connection or Adnyeus verification",()=>{
 const status=externalAiIntegrationStatus({nemotronConfigured:true,adnyeusBridgeConfigured:true});
 assert.equal(status.nemotron.automaticFallback,false);
 assert.equal(status.nemotron.liveHealthChecked,false);
 assert.equal(status.adnyeus.generalChat,false);
 assert.equal(status.adnyeus.status,"local_probe_configured_not_verified");
 assert.equal(status.artex.status,"disabled_for_general_ai");
 const site=externalAiIntegrationStatus({adnyeusSiteConfigured:true});
 assert.equal(site.adnyeus.generalChat,true);
 assert.equal(site.adnyeus.textOnly,true);
 assert.equal(site.adnyeus.tools,false);
 assert.equal(site.adnyeus.desktopActions,false);
});
