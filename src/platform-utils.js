import {createHash} from "node:crypto";

export const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const IDEMPOTENCY_RE=/^[A-Za-z0-9._:-]{8,200}$/;

export function normalizeIdempotencyKey(value){
 if(typeof value!=="string")return null;
 const key=value.trim();
 return IDEMPOTENCY_RE.test(key)?key:null;
}

export function hashChatRequest({userId,message,conversationId=null,provider="auto",model=null,mode="unified"}){
 const payload=JSON.stringify({userId,message:message.trim(),conversationId:conversationId||null,provider,model:model||null,mode});
 return createHash("sha256").update(payload).digest("hex");
}

export function estimateTokens(value){
 if(value===null||value===undefined)return 0;
 const text=typeof value==="string"?value:JSON.stringify(value);
 return Math.max(0,Math.ceil(text.length/4));
}

export function normalizeTags(value){
 if(value===undefined)return undefined;
 if(!Array.isArray(value)||value.length>8)throw Object.assign(new Error("Choose up to 8 conversation tags."),{status:400});
 const tags=[...new Set(value.map(tag=>typeof tag==="string"?tag.trim().toLowerCase():"").filter(Boolean))];
 if(tags.some(tag=>tag.length>30||!/^[\p{L}\p{N}_-]+$/u.test(tag)))throw Object.assign(new Error("Tags may contain only letters, numbers, underscores and hyphens."),{status:400});
 return tags;
}

export function chunkText(source,{maxChunk=6000,overlap=300,maxChunks=100}={}){
 const text=typeof source==="string"?source.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n"):"";
 if(!text.trim())throw Object.assign(new Error("The document contains no readable text."),{status:400});
 if(text.length>1_000_000)throw Object.assign(new Error("Document text exceeds the 1,000,000-character limit."),{status:400});
 if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text))throw Object.assign(new Error("Document contains unsupported control characters."),{status:400});
 const chunks=[];
 let start=0;
 while(start<text.length&&chunks.length<maxChunks){
  let end=Math.min(text.length,start+maxChunk);
  if(end<text.length){
   const boundary=text.lastIndexOf("\n\n",end);
   const wordBoundary=text.lastIndexOf(" ",end);
   const split=boundary>=start+maxChunk/2?boundary:wordBoundary>=start+maxChunk/2?wordBoundary:end;
   if(split>start)end=split;
  }
  const content=text.slice(start,end).trim();
  if(content)chunks.push(content.slice(0,12000));
  if(end>=text.length)break;
  start=Math.max(end-overlap,start+1);
 }
 if(start<text.length&&chunks.length>=maxChunks)throw Object.assign(new Error("Document requires more than 100 chunks."),{status:400});
 return chunks;
}

export function safeMetadata(value){
 if(!value||typeof value!=="object"||Array.isArray(value))return {};
 const output={};
 for(const [key,entry] of Object.entries(value).slice(0,20)){
  if(!/^[a-zA-Z][a-zA-Z0-9_.-]{0,60}$/.test(key))continue;
  if(typeof entry==="string")output[key]=entry.slice(0,180);
  else if(typeof entry==="number"&&Number.isFinite(entry))output[key]=entry;
  else if(typeof entry==="boolean")output[key]=entry;
 }
 return output;
}
