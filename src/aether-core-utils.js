export const RETIRED_AETHER_MODEL="@cf/qwen/qwen3-30b-a3b-fp8";
export const COMPATIBLE_AETHER_MODEL="@cf/google/gemma-4-26b-a4b-it";

export function aetherModelFallback(model){
 return model===RETIRED_AETHER_MODEL?{from:model,to:COMPATIBLE_AETHER_MODEL,reason:"retired_2026-11-20"}:null;
}
export function resolveAetherModel(model){
 return aetherModelFallback(model)?.to||model;
}

function trimTrailingSlashes(value){
 let result=String(value??"").trim();
 while(result.endsWith("/"))result=result.slice(0,-1);
 return result;
}
export function aetherModelCatalogUrl(baseUrl){
 const base=trimTrailingSlashes(baseUrl);
 return /\/models$/i.test(base)?base:base+"/models";
}
export function aetherChatCompletionsUrl(baseUrl){
 const base=trimTrailingSlashes(baseUrl);
 return /\/chat\/completions$/i.test(base)?base:base+"/chat/completions";
}
function textFromContent(content){
 if(content===undefined)return undefined;
 if(content===null)return null;
 if(typeof content==="string")return content;
 if(!Array.isArray(content))return "";
 return content.map(part=>{
  if(typeof part==="string")return part;
  if(part&&typeof part.text==="string")return part.text;
  if(part&&typeof part.content==="string")return part.content;
  return "";
 }).filter(Boolean).join("\n");
}
export function extractAetherChatText(data){
 if(Array.isArray(data?.choices)){
  const message=data.choices[0]?.message;
  return message?textFromContent(message.content):undefined;
 }
 const output=Array.isArray(data?.output)?data.output:[];
 if(!output.length)return undefined;
 return output.flatMap(item=>item?.type==="message"?(item.content||[]).filter(part=>part?.type==="output_text").map(part=>part.text||[]):[]).flat().join("\n");
}

export function extractAetherModels(data){
 const rows=Array.isArray(data?.data)?data.data:Array.isArray(data?.models)?data.models:Array.isArray(data?.result)?data.result:[];
 const unique=new Map();
 for(const row of rows){
  const raw=typeof row?.id==="string"?row.id:typeof row?.model_id==="string"?row.model_id:typeof row?.name==="string"?row.name:"";
  const id=raw.replace(/^models\//,"").trim();
  if(!/^@?[a-zA-Z0-9._:/-]{1,180}$/.test(id)||unique.has(id))continue;
  unique.set(id,{id,name:raw||id,contextLength:Number.isFinite(row?.context_length)?row.context_length:null});
  if(unique.size>=500)break;
 }
 return [...unique.values()].sort((a,b)=>a.name.localeCompare(b.name));
}

export function selectAetherModel(capability,requestedModel,defaultModel,profiles={}){
 if(typeof requestedModel==="string"&&requestedModel.trim())return requestedModel.trim();
 const key=String(capability||"general").toLowerCase().replace(/[^a-z]/g,"");
 const specialist=key==="general"?undefined:profiles?.[key];
 return typeof specialist==="string"&&specialist.trim()?specialist.trim():defaultModel;
}

export function isSecureAetherModelUrl(value){
 try{
  const url=new URL(value);
  const localHost=["localhost","127.0.0.1","[::1]"].includes(url.hostname);
  return (url.protocol==="https:"||(url.protocol==="http:"&&localHost))
   &&!url.username&&!url.password&&!url.search&&!url.hash;
 }catch{return false;}
}

export function isSecureAetherCatalogUrl(value){
 try{
  const url=new URL(value);
  return url.protocol==="https:"&&!url.username&&!url.password&&!url.hash;
 }catch{return false;}
}
