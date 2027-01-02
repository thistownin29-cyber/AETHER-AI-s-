const ADNYEUS_MODEL="adnyeus";
const MAX_MESSAGES=12;
const MAX_TEXT_BYTES=3000;
const MAX_RESPONSE_BYTES=1_000_000;
let chatQueue=Promise.resolve();

export function isSafeAdnyeusSiteUrl(value){
 try{
  const url=new URL(value);
  const hostname=url.hostname.toLowerCase();
  const loopback=["localhost","127.0.0.1","[::1]","::1"].includes(hostname);
  return url.protocol==="http:"&&loopback&&!url.username&&!url.password&&!url.search&&!url.hash&&(url.pathname==="/v1"||url.pathname==="/v1/");
 }catch{return false;}
}

function siteBase(url){
 return String(url).replace(/\/+$/,"");
}

function siteError(message,status=400,code="ADNYEUS_INVALID_REQUEST"){
 return Object.assign(new Error(message),{status,code});
}

function validateConfiguration(url,apiKey){
 if(!isSafeAdnyeusSiteUrl(url))throw siteError("Configure ADNYEUS_SITE_URL as a loopback-only Adnyeus /v1 base URL, such as http://127.0.0.1:17843/v1.",400,"ADNYEUS_INVALID_CONFIGURATION");
 if(typeof apiKey!=="string"||apiKey.length<32||apiKey.length>500||apiKey.trim()!==apiKey)throw siteError("The Adnyeus bridge key is missing or invalid. Keep it in the AETHER server environment.",400,"ADNYEUS_INVALID_CONFIGURATION");
}

function compatibleMessages(messages){
 if(!Array.isArray(messages))throw siteError("Adnyeus requires a valid message list.");
 // AETHER system/context messages are deliberately not forwarded to the bridge.
 const compatible=messages.filter(message=>message?.role!=="system").map(message=>({role:message?.role,content:message?.content}));
 if(!compatible.length||compatible.length>MAX_MESSAGES)throw siteError("Adnyeus accepts between 1 and 12 user/assistant messages.");
 if(compatible.some(message=>!["user","assistant"].includes(message.role)||typeof message.content!=="string"||!message.content.length))throw siteError("Adnyeus accepts only non-empty user and assistant text messages.");
 if(compatible.at(-1).role!=="user")throw siteError("Adnyeus requires the final message to come from the user.");
 const bytes=compatible.reduce((total,message)=>total+Buffer.byteLength(message.content,"utf8"),0);
 if(bytes>MAX_TEXT_BYTES)throw siteError("Adnyeus accepts at most 3,000 bytes of user/assistant text. Shorten this conversation or use AETHER Core.",400,"ADNYEUS_MESSAGE_TOO_LARGE");
 return compatible;
}

function responseAllowance(maxTokens){
 if(!Number.isInteger(maxTokens)||maxTokens<1||maxTokens>512)throw siteError("Adnyeus supports response lengths from 1 to 512 tokens.",400,"ADNYEUS_TOKEN_LIMIT");
 return maxTokens;
}

async function readJson(response){
 const declared=Number(response.headers?.get?.("content-length")||0);
 if(Number.isFinite(declared)&&declared>MAX_RESPONSE_BYTES)throw siteError("The Adnyeus response exceeded the 1 MB safety limit.",502,"ADNYEUS_RESPONSE_INVALID");
 let text="";
 if(response.body?.getReader){
  const reader=response.body.getReader(),decoder=new TextDecoder();let total=0;
  try{
   while(true){
    const {done,value}=await reader.read();if(done)break;
    total+=value.byteLength;
    if(total>MAX_RESPONSE_BYTES){await reader.cancel().catch(()=>{});throw siteError("The Adnyeus response exceeded the 1 MB safety limit.",502,"ADNYEUS_RESPONSE_INVALID");}
    text+=decoder.decode(value,{stream:true});
   }
   text+=decoder.decode();
  }catch(error){
   if(error?.code?.startsWith("ADNYEUS_"))throw error;
   throw siteError("The Adnyeus response could not be read.",502,"ADNYEUS_RESPONSE_INVALID");
  }finally{reader.releaseLock();}
 }else{
  try{text=await response.text();}catch{throw siteError("The Adnyeus response could not be read.",502,"ADNYEUS_RESPONSE_INVALID");}
  if(new TextEncoder().encode(text).byteLength>MAX_RESPONSE_BYTES)throw siteError("The Adnyeus response exceeded the 1 MB safety limit.",502,"ADNYEUS_RESPONSE_INVALID");
 }
 try{return JSON.parse(text);}catch{throw siteError("The Adnyeus response was not valid JSON.",502,"ADNYEUS_RESPONSE_INVALID");}
}

function upstreamError(status){
 if(status===401||status===403)return siteError("Adnyeus rejected the bridge key or request origin.",502,"ADNYEUS_AUTH_FAILED");
 if(status===429)return siteError("Adnyeus is rate-limiting requests. Wait and retry.",429,"ADNYEUS_RATE_LIMITED");
 if(status===503)return siteError("Adnyeus is busy with another answer. Try again soon.",503,"ADNYEUS_BUSY");
 if(status===504)return siteError("Adnyeus did not answer within 90 seconds.",504,"ADNYEUS_TIMEOUT");
 return siteError("Adnyeus returned an unsuccessful response (HTTP "+status+").",502,"ADNYEUS_UPSTREAM_ERROR");
}

async function fetchJson({target,apiKey,method,body,fetchImpl,timeoutMs}){
 if(typeof fetchImpl!=="function")throw siteError("The Adnyeus bridge client is unavailable.",503,"ADNYEUS_UNAVAILABLE");
 let response;
 try{
  response=await fetchImpl(target,{
   method,
   headers:{Accept:"application/json",Authorization:"Bearer "+apiKey,...(body?{"Content-Type":"application/json"}:{})},
   ...(body?{body:JSON.stringify(body)}:{}),
   signal:AbortSignal.timeout(timeoutMs),
   redirect:"error"
  });
 }catch(error){
  if(error?.name==="TimeoutError"||error?.name==="AbortError")throw siteError("The Adnyeus bridge request timed out.",504,"ADNYEUS_TIMEOUT");
  throw siteError("The Adnyeus local bridge could not be reached from the AETHER server. Start it on the same host or use a private server-to-server tunnel.",503,"ADNYEUS_UNREACHABLE");
 }
 const data=await readJson(response);
 if(!response.ok)throw upstreamError(response.status);
 return data;
}

function serializeChat(task){
 const run=chatQueue.then(task,task);
 chatQueue=run.catch(()=>{});
 return run;
}

export async function probeAdnyeusSite({url,apiKey,fetchImpl=globalThis.fetch}={}){
 validateConfiguration(url,apiKey);
 const data=await fetchJson({target:siteBase(url)+"/models",apiKey,method:"GET",fetchImpl,timeoutMs:5000});
 if(!data||typeof data!=="object"||Array.isArray(data))throw siteError("Adnyeus returned an unexpected model-list response.",502,"ADNYEUS_RESPONSE_INVALID");
 const rows=Array.isArray(data?.data)?data.data:Array.isArray(data?.models)?data.models:[];
 return {
  connected:true,
  mode:"text-only-local-bridge-probe",
  source:"Adnyeus /v1/models",
  modelCount:rows.length,
  notice:"This verifies only the Adnyeus text bridge. It does not enable files, desktop tools, MCP, or other device actions."
 };
}

export async function listAdnyeusModels(options){
 await probeAdnyeusSite(options);
 // The bridge accepts the fixed model name "adnyeus"; engine model IDs are not
 // selectable AETHER model IDs.
 return [{id:ADNYEUS_MODEL,name:"Adnyeus local text bridge",contextLength:null}];
}

export async function requestAdnyeusBridge({url,apiKey,model=ADNYEUS_MODEL,messages,maxTokens=256,fetchImpl=globalThis.fetch}={}){
 validateConfiguration(url,apiKey);
 if(model!==ADNYEUS_MODEL)throw siteError("The Adnyeus bridge accepts only the model name 'adnyeus'.",400,"ADNYEUS_MODEL_INVALID");
 const compatible=compatibleMessages(messages),allowance=responseAllowance(maxTokens);
 const body={model:ADNYEUS_MODEL,messages:compatible,max_tokens:allowance};
 const data=await serializeChat(()=>fetchJson({target:siteBase(url)+"/chat/completions",apiKey,method:"POST",body,fetchImpl,timeoutMs:95000}));
 const text=data?.choices?.[0]?.message?.content;
 if(typeof text!=="string"||!text.trim())throw siteError("Adnyeus returned an empty or unreadable response.",502,"ADNYEUS_RESPONSE_INVALID");
 return text.trim();
}

export {ADNYEUS_MODEL};
