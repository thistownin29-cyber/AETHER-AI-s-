const GENERAL_PROVIDER_LIMITS={
 artex:{
  code:"ARTEX_GENERAL_AI_DISABLED",
  message:"ARTEX is disabled for general AI and customer-call actions. Any security-testing use requires a separate, explicitly authorized project and an isolated security workflow."
 }
};

export function assertGeneralProviderAllowed(provider){
 const limit=Object.hasOwn(GENERAL_PROVIDER_LIMITS,provider)?GENERAL_PROVIDER_LIMITS[provider]:null;
 if(limit)throw Object.assign(new Error(limit.message),{status:400,code:limit.code});
 return provider;
}

// The Ollama diagnostic is separate from the documented text bridge in
// adnyeus.js. This optional probe only reads the standard local Ollama model
// list; it never submits a prompt, invokes an agent, or exposes a non-loopback service.
export function isSafeAdnyeusBridgeUrl(value){
 try{
  const url=new URL(value);
  const hostname=url.hostname.toLowerCase();
  const loopback=["localhost","127.0.0.1","[::1]","::1"].includes(hostname);
  return url.protocol==="http:"&&loopback&&!url.username&&!url.password&&!url.search&&!url.hash&&(url.pathname===""||url.pathname==="/");
 }catch{return false;}
}

function bridgeError(message,status=400,code="ADNYEUS_BRIDGE_INVALID"){
 return Object.assign(new Error(message),{status,code});
}

const MAX_BRIDGE_BYTES=1_000_000;
async function readBridgeJson(response){
 const declared=Number(response.headers?.get?.("content-length")||0);
 if(Number.isFinite(declared)&&declared>MAX_BRIDGE_BYTES)throw bridgeError("The local model-list response exceeded the 1 MB safety limit.",502,"ADNYEUS_BRIDGE_RESPONSE_INVALID");
 let text="";
 if(response.body?.getReader){
  const reader=response.body.getReader(),decoder=new TextDecoder();let total=0;
  try{
   while(true){
    const {done,value}=await reader.read();if(done)break;
    total+=value.byteLength;
    if(total>MAX_BRIDGE_BYTES){await reader.cancel().catch(()=>{});throw bridgeError("The local model-list response exceeded the 1 MB safety limit.",502,"ADNYEUS_BRIDGE_RESPONSE_INVALID");}
    text+=decoder.decode(value,{stream:true});
   }
   text+=decoder.decode();
  }catch(error){
   if(error?.code?.startsWith("ADNYEUS_BRIDGE_"))throw error;
   throw bridgeError("The local model-list response could not be read.",502,"ADNYEUS_BRIDGE_RESPONSE_INVALID");
  }finally{reader.releaseLock();}
 }else{
  try{text=await response.text();}catch{throw bridgeError("The local model-list response could not be read.",502,"ADNYEUS_BRIDGE_RESPONSE_INVALID");}
  if(new TextEncoder().encode(text).byteLength>MAX_BRIDGE_BYTES)throw bridgeError("The local model-list response exceeded the 1 MB safety limit.",502,"ADNYEUS_BRIDGE_RESPONSE_INVALID");
 }
 try{return JSON.parse(text);}catch{throw bridgeError("The local model-list response was not valid JSON.",502,"ADNYEUS_BRIDGE_RESPONSE_INVALID");}
}

export async function probeAdnyeusLocalBridge({url,fetchImpl=globalThis.fetch}={}){
 if(!isSafeAdnyeusBridgeUrl(url))throw bridgeError("Configure ADNYEUS_OLLAMA_URL as a loopback-only HTTP Ollama base URL, such as http://127.0.0.1:11434.");
 if(typeof fetchImpl!=="function")throw bridgeError("The local bridge probe is unavailable.",503,"ADNYEUS_BRIDGE_UNAVAILABLE");
 const target=new URL("/api/tags",url);
 let response;
 try{
  response=await fetchImpl(target,{method:"GET",headers:{Accept:"application/json"},signal:AbortSignal.timeout(5000),redirect:"error"});
 }catch{
  throw bridgeError("The local Ollama engine could not be reached from the AETHER server. Start it on the same machine or use AETHER's server-managed inference path.",502,"ADNYEUS_BRIDGE_UNREACHABLE");
 }
 const data=await readBridgeJson(response);
 if(!response.ok)throw bridgeError("The local Ollama engine returned an unreadable or unsuccessful model-list response.",502,"ADNYEUS_BRIDGE_UPSTREAM_ERROR");
 if(!Array.isArray(data?.models))throw bridgeError("The local Ollama engine returned an unexpected model-list response.",502,"ADNYEUS_BRIDGE_RESPONSE_INVALID");
 const models=data.models.map(row=>typeof row?.name==="string"?row.name:typeof row?.model==="string"?row.model:"").filter(name=>name&&/^[@a-zA-Z0-9._:/-]{1,180}$/.test(name)).slice(0,100);
 return {
  connected:true,
  mode:"read-only-local-engine-probe",
  source:"Ollama /api/tags",
  modelCount:models.length,
  models,
  notice:"This verifies only a local Ollama engine. It does not verify or enable Adnyeus MCP, agent execution, prompts, or tool actions."
 };
}

export function externalAiIntegrationStatus({nemotronConfigured=false,adnyeusBridgeConfigured=false,adnyeusSiteConfigured=false}={}){
 return {
  nemotron:{status:nemotronConfigured?"configured_for_explicit_selection":"configure_aether_core",mode:"explicit_model_selection",automaticFallback:false,liveHealthChecked:false},
  adnyeus:{status:adnyeusSiteConfigured?"configured_for_text_bridge":adnyeusBridgeConfigured?"local_probe_configured_not_verified":"not_connected",mode:adnyeusSiteConfigured?"text_only_local_bridge":adnyeusBridgeConfigured?"read_only_loopback_probe":"local_desktop_workflow_only",generalChat:adnyeusSiteConfigured,textOnly:adnyeusSiteConfigured,tools:false,desktopActions:false,liveHealthChecked:false},
  artex:{status:"disabled_for_general_ai",mode:"separate_authorized_security_workflow_only",generalChat:false}
 };
}
