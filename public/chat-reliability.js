import {createDraftId,normalizeDraft,sameDraftRequest,conversationMarkdown} from "./chat-reliability-utils.js";

const chatForm=document.querySelector("#chat-form");
const chatInput=document.querySelector("#chat-input");
const retryButton=document.querySelector("#retry-chat");
const conversationRoot=document.querySelector("#conversation-list");
let volatileDraft=null;
const clearedDraftIds=new Set();
function draftKey(){
 const accountId=document.body.dataset.accountId?.trim();
 const email=((document.querySelector("#account-email")?.textContent||"guest").trim().toLowerCase())||"guest";
 return "aether:"+(accountId||encodeURIComponent(email))+":chat-draft";
}
function readDraft(){
 const key=draftKey();
 if(volatileDraft?.key===key)return volatileDraft.draft;
 try{
  const raw=localStorage.getItem(key);
  if(!raw)return null;
  const draft=normalizeDraft(JSON.parse(raw));
  if(draft)return draft;
  localStorage.removeItem(key);
 }catch{}
 return null;
}
function writeDraft(value){
 const draft=normalizeDraft(value),key=draftKey();
 if(!draft)return false;
 try{
  localStorage.setItem(key,JSON.stringify(draft));
  if(volatileDraft?.key===key)volatileDraft=null;
  return true;
 }catch{
  // Keep the current tab recoverable even when storage is blocked or full.
  volatileDraft={key,draft};
  return false;
 }
}
function clearDraft(id){
 const key=draftKey(),current=readDraft();
 if(id&&current?.id&&current.id!==id)return;
 try{localStorage.removeItem(key);}catch{}
 if(volatileDraft?.key===key)volatileDraft=null;
}
function updateFailedDraftContext(detail){
 const previous=readDraft();
 // Provider changes made while a request is in flight belong to that request.
 // Once it has failed, an explicit picker/recovery change should be the context
 // used by the next retry, not the context of the request that just failed.
 if(!previous?.failed)return;
 const draft=normalizeDraft({
  ...previous,
  provider:detail.provider||previous.provider,
  // Model IDs are provider-specific. In particular, never carry an OpenAI
  // model into Auto/AETHER Core recovery.
  model:detail.model,
  failed:true
 });
 if(draft)writeDraft(draft);
}
window.addEventListener("aether:chat-provider-changed",event=>updateFailedDraftContext(event.detail||{}));
function setStatus(text,error=false){
 const el=document.querySelector("#chat-status");if(!el)return;
 el.textContent=text;el.classList.toggle("error",error);
}
function setRetryVisible(visible){
 if(!retryButton)return;
 retryButton.hidden=!visible;retryButton.disabled=false;
}
function resizeInput(){
 if(!chatInput)return;
 chatInput.style.height="auto";chatInput.style.height=Math.min(chatInput.scrollHeight,140)+"px";
}
function saveSubmittedDraft(detail){
 const previous=readDraft();
 const request={message:detail.message,conversationId:detail.conversationId??null,provider:detail.provider||"auto",model:detail.model,mode:detail.mode||"unified"};
 // A failed draft with identical context is a retry of the same operation.
 // Changed text or routing deliberately receives a fresh idempotency key.
 const reusable=previous?.failed&&sameDraftRequest(previous,request);
 const id=reusable?previous.id:createDraftId();
 const draft=normalizeDraft({
  id,idempotencyKey:reusable?(previous.idempotencyKey||previous.id):id,message:detail.message,
  conversationId:detail.conversationId??null,provider:detail.provider||"auto",
  model:detail.model,mode:detail.mode||"unified",failed:false
 });
 if(!draft)return null;
 const persistent=writeDraft(draft);
 if(chatForm)chatForm.dataset.draftId=draft.id;
 return {draft,persistent};
}
function restoreDraft(){
 const draft=readDraft();
 if(!draft){setRetryVisible(false);return;}
 if(chatInput){chatInput.value=draft.message;resizeInput();}
 if(chatForm)chatForm.dataset.draftId=draft.id;
 setRetryVisible(true);
 const restored=window.aetherRestoreChatState?.({conversationId:draft.conversationId,provider:draft.provider,model:draft.model,mode:draft.mode},true);
 const announce=()=>setStatus("Recovered a saved draft from this browser. Press Retry saved message or Send.",false);
 if(restored?.then)restored.then(ok=>{if(ok)announce();}).catch(()=>setStatus("The saved draft could not be restored. Your message is still available for retry.",true));
 else announce();
}

// The main chat handler emits these events synchronously, so draft IDs and
// request context cannot depend on module listener registration order.
window.addEventListener("aether:chat-submitted",event=>{
 const saved=saveSubmittedDraft(event.detail||{});
 if(saved){
  clearedDraftIds.delete(saved.draft.id);
  event.detail.draftId=saved.draft.id;event.detail.idempotencyKey=saved.draft.idempotencyKey;event.detail.persistent=saved.persistent;
 }
 setRetryVisible(false);
});
window.addEventListener("aether:chat-failed",event=>{
 const detail=event.detail||{},previous=readDraft();
 // A response can succeed before a late failure event is delivered. Never
 // recreate a cleared draft from that stale event.
 if(detail.draftId&&clearedDraftIds.has(detail.draftId)){detail.stale=true;return;}
 if(detail.draftId&&previous&&previous.id!==detail.draftId){detail.stale=true;return;}
 const draft=normalizeDraft({
  id:detail.draftId||previous?.id||createDraftId(),
  idempotencyKey:detail.idempotencyKey||previous?.idempotencyKey||detail.draftId,
  message:typeof detail.message==="string"?detail.message:chatInput?.value||"",
  conversationId:detail.conversationId??previous?.conversationId??null,
  provider:detail.provider||previous?.provider||"auto",
  model:detail.model??previous?.model,mode:detail.mode||previous?.mode||"unified",
  savedAt:new Date().toISOString(),failed:true
 });
 if(!draft)return;
 const persistent=writeDraft(draft);
 detail.draftId=draft.id;detail.persistent=persistent;
 if(chatForm)chatForm.dataset.draftId=draft.id;
 if(chatInput&&!chatInput.value.trim()){chatInput.value=draft.message;resizeInput();}
 setRetryVisible(true);
});
window.addEventListener("aether:chat-succeeded",event=>{
 const id=event.detail?.draftId;
 if(id){
  clearedDraftIds.add(id);
  // clearDraft still protects a newer draft if another request replaced it.
  clearDraft(id);
 }
 if(!readDraft()){setRetryVisible(false);if(chatForm)delete chatForm.dataset.draftId;}
});
window.addEventListener("aether:workspace-hidden",()=>{
 // Keep the persisted draft for the same account, but do not leave it visible
 // on the sign-in screen or expose it to the next account.
 if(chatInput){chatInput.value="";chatInput.style.height="auto";}
 if(chatForm)delete chatForm.dataset.draftId;
 setRetryVisible(false);
});
window.addEventListener("aether:workspace-ready",restoreDraft);

retryButton?.addEventListener("click",async()=>{
 const draft=readDraft();if(!draft)return;
 retryButton.disabled=true;
 try{
  if(chatInput){chatInput.value=draft.message;resizeInput();}
  const restored=await window.aetherRestoreChatState?.({conversationId:draft.conversationId,provider:draft.provider,model:draft.model,mode:draft.mode},true);
  if(restored===false){setStatus("The saved conversation could not be loaded. Your draft is still available; try again or start a new chat.",true);setRetryVisible(true);return;}
  if(chatForm)chatForm.dataset.draftId=draft.id;
  // Keep the failed marker until the retry succeeds so the submitted-draft
  // handler can reuse this draft's idempotency key.
  writeDraft({...draft,failed:true,idempotencyKey:draft.idempotencyKey||draft.id});setRetryVisible(false);
  chatForm?.requestSubmit();
 }catch(error){setStatus(error.message||"The saved draft could not be restored.",true);setRetryVisible(true);}
 finally{retryButton.disabled=false;}
});

async function refreshConversations(){
 if(window.aetherRefreshConversations)await window.aetherRefreshConversations();
}
function apiRequest(path,options){
 if(typeof window.aetherApi!=="function")throw new Error("Chat controls are still loading. Please try again.");
 return window.aetherApi(path,options);
}
conversationRoot?.addEventListener("click",async event=>{
 const target=event.target;
 const rename=target?.closest?.(".conversation-rename");
 if(rename){
  const id=rename.dataset.conversationId,current=rename.dataset.title||"conversation";
  const title=window.prompt("Rename conversation",current);if(title===null)return;
  rename.disabled=true;
  try{
   await apiRequest("/api/conversations/"+encodeURIComponent(id),{method:"PUT",body:JSON.stringify({title})});
   await refreshConversations();setStatus("Conversation renamed.",false);
  }catch(error){setStatus(error.message,true);}
  finally{rename.disabled=false;}
  return;
 }
 const exportButton=target?.closest?.(".conversation-export");
 if(!exportButton)return;
 const id=exportButton.dataset.conversationId;exportButton.disabled=true;
 try{
  const data=await apiRequest("/api/conversations/"+encodeURIComponent(id));
  const blob=new Blob([conversationMarkdown(data)],{type:"text/markdown;charset=utf-8"}),url=URL.createObjectURL(blob),link=document.createElement("a");
  const safeId=String(id).replace(/[^a-zA-Z0-9-]/g,"")||"conversation";
  link.href=url;link.download="aether-conversation-"+safeId+".md";document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);setStatus("Conversation exported as Markdown. Store it securely because it may contain private content.",false);
 }catch(error){setStatus(error.message,true);}
 finally{exportButton.disabled=false;}
});
