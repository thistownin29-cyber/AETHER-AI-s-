const PROVIDERS=new Set(["auto","aether","nemotron","adnyeus","openai","anthropic","gemini","openrouter"]);
const MODES=new Set(["standard","unified","deep"]);
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MODEL_RE=/^@?[a-zA-Z0-9._:/-]{1,100}$/;
const IDEMPOTENCY_RE=/^[A-Za-z0-9._:-]{8,200}$/;

export function createDraftId(){
 return globalThis.crypto?.randomUUID?.()||"draft-"+Date.now()+"-"+Math.random().toString(36).slice(2);
}

export function normalizeDraft(value){
 if(!value||typeof value!=="object"||typeof value.message!=="string")return null;
 const message=value.message.trim();
 // Keep recovered text even when it exceeds the composer limit. The server
 // still validates submissions; discarding here would silently lose the draft.
 if(!message)return null;
 const conversationId=value.conversationId===null||value.conversationId===undefined||value.conversationId===""?null:(typeof value.conversationId==="string"&&UUID_RE.test(value.conversationId)?value.conversationId:null);
 const provider=PROVIDERS.has(value.provider)?value.provider:"auto";
 const mode=MODES.has(value.mode)?value.mode:"unified";
 const model=typeof value.model==="string"&&MODEL_RE.test(value.model)?value.model:undefined;
 const id=typeof value.id==="string"&&/^[a-zA-Z0-9-]{1,100}$/.test(value.id)?value.id:createDraftId();
 const savedAt=typeof value.savedAt==="string"&&!Number.isNaN(Date.parse(value.savedAt))?value.savedAt:new Date().toISOString();
 const normalized={id,message,conversationId,provider,mode,savedAt,failed:value.failed===true};
 if(model)normalized.model=model;
 if(typeof value.idempotencyKey==="string"&&IDEMPOTENCY_RE.test(value.idempotencyKey))normalized.idempotencyKey=value.idempotencyKey;
 return normalized;
}

export function sameDraftRequest(left,right){
 if(!left||!right)return false;
 return left.message===right.message&&(left.conversationId||null)===(right.conversationId||null)&&(left.provider||"auto")===(right.provider||"auto")&&(left.model||null)===(right.model||null)&&(left.mode||"unified")===(right.mode||"unified");
}

export function conversationMarkdown(data){
 const title=typeof data?.conversation?.title==="string"&&data.conversation.title.trim()?data.conversation.title.trim():"AETHER conversation";
 const messages=Array.isArray(data?.messages)?data.messages.filter(message=>message&&(message.role==="user"||message.role==="assistant")&&typeof message.content==="string"):[];
 const sections=messages.map(message=>{
  const heading=message.role==="user"?"You":"AETHER";
  const meta=typeof message.provider==="string"&&message.provider?"\n\n_"+message.provider+(typeof message.model==="string"&&message.model?" · "+message.model:"")+"_":"";
  return "## "+heading+meta+"\n\n"+message.content;
 });
 return ["# "+title,...sections].join("\n\n");
}
