import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
import {pool} from "./db.js";
import {config} from "./config.js";
import {aetherCoreStatus,probeAetherCore,requestAetherCore,listAetherModels} from "./aether-core.js";
import {selectAetherModel,resolveAetherModel} from "./aether-core-utils.js";
import {assertGeneralProviderAllowed} from "./external-ai.js";
import {ADNYEUS_MODEL,listAdnyeusModels,probeAdnyeusSite,requestAdnyeusBridge} from "./adnyeus.js";

const providers={
 aether:{label:"AETHER Core",defaultModel:resolveAetherModel(config.AETHER_MODEL_NAME),endpoint:null},
 nemotron:{label:"Nemotron · AETHER Core",defaultModel:config.AETHER_NEMOTRON_MODEL_NAME||"",endpoint:null},
 adnyeus:{label:"Adnyeus · local text bridge",defaultModel:ADNYEUS_MODEL,endpoint:null},
 openai:{label:"OpenAI",defaultModel:"gpt-4.1-mini",endpoint:"https://api.openai.com/v1/responses"},
 anthropic:{label:"Claude",defaultModel:"claude-opus-5-6",endpoint:"https://api.anthropic.com/v1/messages"},
 gemini:{label:"Gemini",defaultModel:"gemini-2.5-flash"},
 openrouter:{label:"OpenRouter (multi-provider)",defaultModel:"openai/gpt-4.1-mini",endpoint:"https://openrouter.ai/api/v1/chat/completions"}
};
const CORE_SETUP_MESSAGE="AETHER Core is not configured. For free AI, start Ollama or vLLM on your own machine/server, then set AETHER_MODEL_BASE_URL and AETHER_MODEL_NAME in the AETHER server environment. No personal API key is required for a local runtime. External AI providers are never used automatically. Open Intelligence → AETHER Core → Free local setup for the guide.";
const coreSetupError=()=>Object.assign(new Error(CORE_SETUP_MESSAGE),{status:409,code:"AETHER_CORE_NOT_CONFIGURED"});
const key=()=>{if(!config.CREDENTIAL_ENCRYPTION_KEY)throw Object.assign(new Error("Provider connections are not configured on this server."),{status:503});return Buffer.from(config.CREDENTIAL_ENCRYPTION_KEY,"hex");};
function encrypt(value){const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key(),iv);const ciphertext=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);return {ciphertext:ciphertext.toString("base64"),iv:iv.toString("base64"),tag:cipher.getAuthTag().toString("base64")};}
function decrypt(row){const decipher=createDecipheriv("aes-256-gcm",key(),Buffer.from(row.iv,"base64"));decipher.setAuthTag(Buffer.from(row.auth_tag,"base64"));return Buffer.concat([decipher.update(Buffer.from(row.ciphertext,"base64")),decipher.final()]).toString("utf8");}
const providerCapabilities={
 aether:["self-hosted text generation","task-aware model selection","no personal API key"],
 nemotron:["optional Nemotron model through AETHER Core","live compatible model catalog","no separate provider key"],
 adnyeus:["text-only local bridge generation","fixed adnyeus model","no tools or desktop actions"],
 openai:["OpenAI Responses text generation","live model catalog when connected"],
 anthropic:["Claude Messages text generation","live model catalog when connected"],
 gemini:["Gemini text generation","live model catalog when connected"],
 openrouter:["OpenRouter chat completions","aggregate model catalog when connected"]
};
export const providerInfo=Object.entries(providers).map(([id,p])=>({id,label:p.label,defaultModel:p.defaultModel,isNative:["aether","nemotron"].includes(id),serverManaged:isServerManagedProvider(id),capabilities:providerCapabilities[id]}));
// Nemotron is an optional model selection on the server-managed AETHER Core
// endpoint, not a separate provider or an implicit automatic fallback.
export function resolveProviderId(provider){
 return provider==="nemotron"?"aether":provider;
}
export function isServerManagedProvider(provider){
 return ["aether","nemotron","adnyeus"].includes(provider);
}
async function adnyeusConnection(){
 const configured=Boolean(config.ADNYEUS_SITE_URL&&config.ADNYEUS_SITE_KEY);
 if(!configured)return {configured:false,reachable:false,reason:"not_configured",description:"Set ADNYEUS_SITE_URL and ADNYEUS_SITE_KEY on the AETHER server to enable the text-only local bridge."};
 try{
  const probe=await probeAdnyeusSite({url:config.ADNYEUS_SITE_URL,apiKey:config.ADNYEUS_SITE_KEY});
  return {configured:true,reachable:probe.connected,reason:null,description:probe.notice};
 }catch(error){
  return {configured:true,reachable:false,reason:error.code||"unreachable",description:error.message};
 }
}
export async function listProviders(req,res){
 const [core,adnyeus,q]=await Promise.all([probeAetherCore(),adnyeusConnection(),pool.query("SELECT c.provider, true AS has_key, (p.accepted_at IS NOT NULL AND p.revoked_at IS NULL) AS consented FROM provider_credentials c LEFT JOIN provider_connection_consents p ON p.user_id=c.user_id AND p.provider=c.provider WHERE c.user_id=$1",[req.user.id])]);
 res.json({providers:providerInfo.map(p=>{
  if(p.id==="adnyeus")return {...p,hasKey:false,consented:false,connected:adnyeus.reachable,configured:adnyeus.configured,reachable:adnyeus.reachable,setupRequired:!adnyeus.configured,description:adnyeus.description,reason:adnyeus.reason};
  if(isServerManagedProvider(p.id))return {...p,hasKey:false,consented:false,connected:core.reachable,configured:core.configured,reachable:core.reachable,setupRequired:core.reason==="not_configured",description:p.id==="nemotron"?"Optional Nemotron selection through the configured AETHER Core compatible endpoint; choose a live model ID.":core.description,reason:core.reason};
  const row=q.rows.find(r=>r.provider===p.id);
  return {...p,hasKey:Boolean(row),consented:Boolean(row?.consented),connected:Boolean(row?.consented),configured:Boolean(row?.consented)};
 })});
}
export async function listModels(req,res){
 const requestedProvider=String(req.query.provider||"");
 assertGeneralProviderAllowed(requestedProvider);
 if(!Object.hasOwn(providers,requestedProvider))return res.status(400).json({error:"Choose a supported provider."});
 const provider=resolveProviderId(requestedProvider);
 if(provider==="adnyeus"){
  if(!config.ADNYEUS_SITE_URL||!config.ADNYEUS_SITE_KEY)return res.status(409).json({error:"Adnyeus is not configured. Set ADNYEUS_SITE_URL and ADNYEUS_SITE_KEY on the AETHER server.",code:"ADNYEUS_NOT_CONFIGURED"});
  try{
   const models=await listAdnyeusModels({url:config.ADNYEUS_SITE_URL,apiKey:config.ADNYEUS_SITE_KEY});
   return res.json({provider:"adnyeus",models,source:"live Adnyeus text bridge"});
  }catch(error){return res.status(error.status||502).json({error:error.message||"Could not load the Adnyeus text bridge.",code:error.code});}
 }
 if(provider==="aether"){
  const core=await probeAetherCore();
  if(!core.reachable)return res.status(409).json({error:core.reason==="not_configured"?CORE_SETUP_MESSAGE:core.description+" Check that your Ollama or vLLM server is running and its HTTPS endpoint is reachable from the AETHER server.",code:core.reason==="not_configured"?"AETHER_CORE_NOT_CONFIGURED":"AETHER_CORE_UNREACHABLE"});
  try{
   let models=await listAetherModels();
   if(requestedProvider==="nemotron"){
    const configuredNemotron=config.AETHER_NEMOTRON_MODEL_NAME;
    models=models.filter(item=>/nemotron/i.test(item.id+" "+item.name)||item.id===configuredNemotron);
    if(!models.length)return res.status(409).json({error:"The live AETHER Core catalog did not contain a Nemotron-identified model. Verify the endpoint and model ID; AETHER will not substitute an unrelated model.",code:"NEMOTRON_MODEL_UNAVAILABLE"});
   }else{
    const defaultModel=resolveAetherModel(config.AETHER_MODEL_NAME);
    if(!models.some(item=>item.id===defaultModel))models.unshift({id:defaultModel,name:(defaultModel===config.AETHER_MODEL_NAME?"Configured default · ":"Compatibility default · ")+defaultModel,contextLength:null});
   }
   return res.json({provider:requestedProvider,models:models.slice(0,500),source:"live AETHER inference-host catalog",...(requestedProvider==="nemotron"?{defaultModel:config.AETHER_NEMOTRON_MODEL_NAME||null}:{})});
  }catch(error){return res.status(error.status||502).json({error:error.message||"Could not load AETHER Core models."});}
 }
 const apiKey=await credential(req.user.id,provider);
 if(!apiKey)return res.status(409).json({error:"Connect this provider before loading its model catalog."});
 const requests={
  openai:{url:"https://api.openai.com/v1/models",headers:{Authorization:"Bearer "+apiKey}},
  anthropic:{url:"https://api.anthropic.com/v1/models?limit=100",headers:{"x-api-key":apiKey,"anthropic-version":"2023-06-01"}},
  gemini:{url:"https://generativelanguage.googleapis.com/v1beta/models",headers:{"x-goog-api-key":apiKey}},
  openrouter:{url:"https://openrouter.ai/api/v1/models",headers:{Authorization:"Bearer "+apiKey}}
 };
 try{
  const response=await fetch(requests[provider].url,{headers:requests[provider].headers,signal:AbortSignal.timeout(15000),redirect:"error"});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Object.assign(new Error(data.error?.message||"Could not load this provider's model catalog."),{status:502});
  const rows=data.data||data.models||[];
  const models=rows.map(m=>({id:m.id||m.name?.replace(/^models\//,""),name:m.name||m.id,contextLength:m.context_length||null}))
   .filter(m=>m.id&&/^@?[a-zA-Z0-9._:/-]{1,180}$/.test(m.id))
   .sort((a,b)=>a.name.localeCompare(b.name)).slice(0,500);
  res.json({provider,models,source:"live provider catalog"});
 }catch(error){res.status(error.status||502).json({error:error.status?error.message:"The provider model catalog is temporarily unavailable."});}
}
export async function verifyProviderKey(provider,apiKey){
 const endpoints={
  openai:{url:"https://api.openai.com/v1/models",headers:{Authorization:"Bearer "+apiKey}},
  anthropic:{url:"https://api.anthropic.com/v1/models",headers:{"x-api-key":apiKey,"anthropic-version":"2023-06-01"}},
  gemini:{url:"https://generativelanguage.googleapis.com/v1beta/models",headers:{"x-goog-api-key":apiKey}},
  openrouter:{url:"https://openrouter.ai/api/v1/key",headers:{Authorization:"Bearer "+apiKey}}
 };
 const target=Object.hasOwn(endpoints,provider)?endpoints[provider]:null;
 if(!target)throw Object.assign(new Error("Choose a supported provider."),{status:400});
 try{
  const response=await fetch(target.url,{method:"GET",headers:target.headers,signal:AbortSignal.timeout(15000),redirect:"error"});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){
   const details=data.error||{},raw=String(details.message||data.message||""),code=String(details.code||details.type||data.code||"").toLowerCase(),diagnostic=(code+" "+raw).toLowerCase();
   if(response.status===402||/insufficient_quota|payment_required|billing|credit balance|out of credits|hard_limit/.test(diagnostic)){
    throw Object.assign(new Error("The provider reports that its billing or usage quota is exhausted. Resolve billing with the provider, or configure AETHER Core and select Auto. Your key has not been saved."),{status:402,code:"PROVIDER_BILLING_EXHAUSTED"});
   }
   if(response.status===429){
    throw Object.assign(new Error("The provider is rate-limiting key verification. Wait and retry, or check its usage limits. Your key has not been saved."),{status:429,code:"PROVIDER_RATE_LIMITED"});
   }
   throw Object.assign(new Error("The provider rejected this API key (HTTP "+response.status+"). Check the key and its account access. Your key has not been saved."),{status:400});
  }
  const available=provider==="gemini"?data?.models:data?.data;
  if(provider!=="openrouter"&&!Array.isArray(available))throw Object.assign(new Error("The provider returned an unexpected model-list response."),{status:502});
 }catch(error){
  if(error.status)throw error;
  throw Object.assign(new Error("Could not verify the provider key because the provider could not be reached. Try again."),{status:502});
 }
}
export async function saveProvider(req,res){const {provider,apiKey,consent}=req.body??{};assertGeneralProviderAllowed(provider);if(isServerManagedProvider(provider))return res.status(400).json({error:"Server-managed model selections are configured on the AETHER server, not by a personal API key."});if(!Object.hasOwn(providers,provider)||typeof apiKey!=="string"||apiKey.length<12||apiKey.length>500)return res.status(400).json({error:"Choose a supported provider and enter a valid API key."});if(consent!==true)return res.status(403).json({error:"Review the connection disclosure and explicitly approve this provider before connecting."});await verifyProviderKey(provider,apiKey);const encrypted=encrypt(apiKey),client=await pool.connect();try{await client.query("BEGIN");await client.query("INSERT INTO provider_credentials(user_id,provider,ciphertext,iv,auth_tag) VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,provider) DO UPDATE SET ciphertext=EXCLUDED.ciphertext,iv=EXCLUDED.iv,auth_tag=EXCLUDED.auth_tag,updated_at=now()",[req.user.id,provider,encrypted.ciphertext,encrypted.iv,encrypted.tag]);await client.query("INSERT INTO provider_connection_consents(user_id,provider,disclosure_version,accepted_at,revoked_at) VALUES($1,$2,'provider-v1-2026-12',now(),NULL) ON CONFLICT(user_id,provider) DO UPDATE SET disclosure_version=EXCLUDED.disclosure_version,accepted_at=now(),revoked_at=NULL",[req.user.id,provider]);await client.query("COMMIT");}catch(error){await client.query("ROLLBACK").catch(()=>{});throw error;}finally{client.release();}res.status(201).json({connected:true,provider,consentRecorded:true});}
export async function removeProvider(req,res){const {provider}=req.params;assertGeneralProviderAllowed(provider);if(isServerManagedProvider(provider))return res.status(400).json({error:"Server-managed model selections cannot be disconnected as personal provider keys."});if(!Object.hasOwn(providers,provider))return res.status(400).json({error:"Unknown provider."});const client=await pool.connect();try{await client.query("BEGIN");await client.query("UPDATE provider_connection_consents SET revoked_at=now() WHERE user_id=$1 AND provider=$2 AND revoked_at IS NULL",[req.user.id,provider]);await client.query("DELETE FROM provider_credentials WHERE user_id=$1 AND provider=$2",[req.user.id,provider]);await client.query("COMMIT");}catch(error){await client.query("ROLLBACK").catch(()=>{});throw error;}finally{client.release();}res.status(204).end();}
async function credential(userId,provider){provider=resolveProviderId(provider);if(provider==="adnyeus")return config.ADNYEUS_SITE_URL&&config.ADNYEUS_SITE_KEY?config.ADNYEUS_SITE_KEY:null;if(provider==="aether")return config.AETHER_MODEL_BASE_URL?(config.AETHER_MODEL_API_KEY||"aether-core-server-managed"):null;const q=await pool.query("SELECT c.ciphertext,c.iv,c.auth_tag FROM provider_credentials c JOIN provider_connection_consents p ON p.user_id=c.user_id AND p.provider=c.provider AND p.revoked_at IS NULL WHERE c.user_id=$1 AND c.provider=$2",[userId,provider]);return q.rows[0]?decrypt(q.rows[0]):null;}

function textFromParts(parts){
 if(typeof parts==="string")return parts;
 if(!Array.isArray(parts))return "";
 return parts.map(part=>{
  if(typeof part==="string")return part;
  if(!part||typeof part!=="object")return "";
  if(typeof part.text==="string")return part.text;
  if(typeof part.content==="string")return part.content;
  return "";
 }).filter(Boolean).join("\n");
}

function extractProviderText(provider,data){
 if(provider==="openai"){
  if(!Array.isArray(data?.output))return "";
  return data.output.flatMap(item=>{
   if(item?.type!=="message"||!Array.isArray(item?.content))return [];
   return item.content.filter(part=>part?.type==="output_text"&&typeof part?.text==="string").map(part=>part.text);
  }).join("\n");
 }
 if(provider==="anthropic")return textFromParts(data?.content);
 if(provider==="openrouter")return textFromParts(data?.choices?.[0]?.message?.content);
 if(provider==="gemini")return textFromParts(data?.candidates?.[0]?.content?.parts);
 return "";
}

export async function requestProvider(provider,apiKey,model,messages,options={}){
 assertGeneralProviderAllowed(provider);
 provider=resolveProviderId(provider);
 const spec=Object.hasOwn(providers,provider)?providers[provider]:null;
 if(!spec)throw Object.assign(new Error("Choose a supported AI provider."),{status:400});
 if(provider==="adnyeus"){
  if(!config.ADNYEUS_SITE_URL||!config.ADNYEUS_SITE_KEY)throw Object.assign(new Error("Adnyeus is not configured. Set ADNYEUS_SITE_URL and ADNYEUS_SITE_KEY on the AETHER server."),{status:409,code:"ADNYEUS_NOT_CONFIGURED"});
  return await requestAdnyeusBridge({url:config.ADNYEUS_SITE_URL,apiKey,model:model||ADNYEUS_MODEL,messages,maxTokens:options.maxTokens??256});
 }
 let url=spec.endpoint,headers={"Content-Type":"application/json"},body;
 const system=messages.filter(m=>m.role==="system").map(m=>m.content).filter(Boolean).join("\n\n");
 if(provider==="aether")return await requestAetherCore(messages,model,options);
 if(provider==="openai"){headers.Authorization="Bearer "+apiKey;body={model,instructions:system,input:messages.filter(m=>m.role!=="system"),...(options.temperature!==undefined?{temperature:options.temperature}:{}),...(options.maxTokens!==undefined?{max_output_tokens:options.maxTokens}:{})};}
 else if(provider==="anthropic"){headers["x-api-key"]=apiKey;headers["anthropic-version"]="2023-06-01";body={model,max_tokens:options.maxTokens??4096,messages:messages.filter(m=>m.role!=="system"),system,...(options.temperature!==undefined?{temperature:options.temperature}:{})};}
 else if(provider==="gemini"){headers["x-goog-api-key"]=apiKey;url=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;body={contents:messages.filter(m=>m.role!=="system").map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content}]})),systemInstruction:system?{parts:[{text:system}]}:undefined,generationConfig:{maxOutputTokens:options.maxTokens??4096,...(options.temperature!==undefined?{temperature:options.temperature}:{})}};}
 else if(provider==="openrouter"){headers.Authorization="Bearer "+apiKey;body={model,messages,...(options.temperature!==undefined?{temperature:options.temperature}:{}),...(options.maxTokens!==undefined?{max_tokens:options.maxTokens}:{})};}
 let response;
 try{response=await fetch(url,{method:"POST",headers,body:JSON.stringify(body),signal:AbortSignal.timeout(60000),redirect:"error"});}
 catch{throw Object.assign(new Error(spec.label+" could not be reached. Check your connection and try again, or select another connected provider."),{status:502,code:"PROVIDER_UNAVAILABLE"});}
 const data=await response.json().catch(()=>({}));
 if(!response.ok){
  const details=data.error||{},raw=String(details.message||data.message||"The AI provider rejected the request."),code=String(details.code||details.type||data.code||"").toLowerCase(),diagnostic=(code+" "+raw).toLowerCase();
  if(response.status===402||/insufficient_quota|payment_required|billing|credit balance|out of credits|hard_limit/.test(diagnostic)){
   throw Object.assign(new Error(spec.label+" reports that its API credit balance or billing limit is exhausted. Add credits or resolve billing with that provider, then retry. AETHER itself does not charge message credits. To stay independent, configure AETHER Core and select Auto; external providers require explicit manual selection."),{status:402,code:"PROVIDER_BILLING_EXHAUSTED"});
  }
  if(response.status===429){
   throw Object.assign(new Error(spec.label+" is rate-limiting requests or has reached a usage quota. Wait and retry, check that provider's usage limits, or explicitly select another connected provider. Auto uses AETHER Core only."),{status:429,code:"PROVIDER_RATE_LIMITED"});
  }
  if(response.status===401||response.status===403){
   throw Object.assign(new Error(spec.label+" rejected its API key or account permission. Reconnect a valid key in AI Connections."),{status:502,code:"PROVIDER_AUTH_FAILED"});
  }
  throw Object.assign(new Error(spec.label+" returned an error (HTTP "+response.status+"). Try again or select another connected provider."),{status:502,code:"PROVIDER_UPSTREAM_ERROR",upstreamStatus:response.status});
 }
 const text=extractProviderText(provider,data);
 if(typeof text!=="string"||!text.trim())throw Object.assign(new Error("The provider returned an empty response or unreadable content. Try again."),{status:502,code:"PROVIDER_RESPONSE_INVALID"});
 return text.trim();
}
export async function generateReply(userId,requestedProvider,requestedModel,messages,capability="general",options={}){
 assertGeneralProviderAllowed(requestedProvider);
 const automatic=requestedProvider==="auto";
 const order=automatic?["aether"]:[requestedProvider];
 if(requestedModel!==undefined&&(typeof requestedModel!=="string"||! /^@?[a-zA-Z0-9._:/-]{1,100}$/.test(requestedModel)))throw Object.assign(new Error("Invalid model identifier."),{status:400});
 if(!automatic&&!Object.hasOwn(providers,requestedProvider))throw Object.assign(new Error("Choose a supported AI provider."),{status:400});
 if(requestedProvider==="nemotron"&&!requestedModel&&!config.AETHER_NEMOTRON_MODEL_NAME)throw Object.assign(new Error("Choose a Nemotron model from the live AETHER Core catalog, or configure AETHER_NEMOTRON_MODEL_NAME on the server."),{status:400,code:"NEMOTRON_MODEL_REQUIRED"});
 if(requestedProvider==="adnyeus"&&requestedModel&&requestedModel!==ADNYEUS_MODEL)throw Object.assign(new Error("The Adnyeus bridge accepts only the model name 'adnyeus'."),{status:400,code:"ADNYEUS_MODEL_INVALID"});
 let lastError=null,foundCredential=false;
 for(const requested of order){
  const provider=resolveProviderId(requested);
  if(!Object.hasOwn(providers,provider))continue;
  const apiKey=await credential(userId,requested);
  if(!apiKey)continue;
  foundCredential=true;
  const model=provider==="aether"
   ?requested==="nemotron"?requestedModel||config.AETHER_NEMOTRON_MODEL_NAME:selectAetherModel(capability,requestedModel,providers[provider].defaultModel,{
    coding:config.AETHER_MODEL_CODING,research:config.AETHER_MODEL_RESEARCH,quant:config.AETHER_MODEL_QUANT,
    sports:config.AETHER_MODEL_SPORTS,creative:config.AETHER_MODEL_CREATIVE,planning:config.AETHER_MODEL_PLANNING,
    analysis:config.AETHER_MODEL_ANALYSIS
   })
   :requestedModel||providers[provider].defaultModel;
  try{return {provider:requested,model,text:await requestProvider(provider,apiKey,model,messages,options)};}
  catch(error){lastError=error;if(!automatic||requestedModel!==undefined)throw error;}
 }
 if(lastError)throw lastError;
 if(!foundCredential&&requestedProvider==="adnyeus")throw Object.assign(new Error("Adnyeus is not configured. Set ADNYEUS_SITE_URL and ADNYEUS_SITE_KEY on the AETHER server, then start its local text bridge."),{status:409,code:"ADNYEUS_NOT_CONFIGURED"});
 if(!foundCredential&&(automatic||isServerManagedProvider(requestedProvider)))throw coreSetupError();
 throw Object.assign(new Error(!foundCredential?"That provider is not connected. Add its API key and explicitly select it in Settings first.":"No selected provider could complete the request."),{status:409});
}
