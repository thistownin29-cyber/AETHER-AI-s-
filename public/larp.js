import {buildLarpPrompt,normalizeLarpSession,validateLarpSession} from "/larp-utils.js?v=20261230-larp-planner-1";

const root=document.querySelector("#roleplay-section");
if(root){
 const $=(selector)=>root.querySelector(selector);
 const $$=(selector)=>[...root.querySelectorAll(selector)];
 const tabs=$$("[data-larp-tab]");
 const panels=$$("[data-larp-panel]");
 function activateTab(id,{focus=false}={}){
  if(!tabs.some(button=>button.dataset.larpTab===id))return;
  panels.forEach(panel=>{panel.hidden=panel.dataset.larpPanel!==id;});
  tabs.forEach(button=>{
   const selected=button.dataset.larpTab===id;
   button.setAttribute("aria-selected",String(selected));
   button.tabIndex=selected?0:-1;
   if(selected&&focus)button.focus();
  });
 }
 tabs.forEach((button,index)=>{
  button.addEventListener("click",()=>activateTab(button.dataset.larpTab));
  button.addEventListener("keydown",event=>{
   if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
   event.preventDefault();
   let next=index;
   if(event.key==="ArrowLeft")next=(index-1+tabs.length)%tabs.length;
   if(event.key==="ArrowRight")next=(index+1)%tabs.length;
   if(event.key==="Home")next=0;
   if(event.key==="End")next=tabs.length-1;
   activateTab(tabs[next].dataset.larpTab,{focus:true});
  });
 });

 const cards=$$(".larp-card");
 const filters=$$("[data-larp-filter]");
 const count=$("#larp-count");
 function applyFilter(filter){
  let visible=0;
  cards.forEach(card=>{const show=filter==="all"||card.dataset.larpCategory===filter;card.hidden=!show;if(show)visible++;});
  filters.forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.larpFilter===filter)));
  if(count)count.textContent=visible+" concept"+(visible===1?"":"s");
 }
 filters.forEach(button=>button.addEventListener("click",()=>applyFilter(button.dataset.larpFilter)));

 const hubCards=$$("[data-hub-category]");
 const hubFilters=$$("[data-hub-filter]");
 const hubSearch=$("#larp-hub-search"),hubCount=$("#larp-hub-count"),hubEmpty=$("#larp-hub-empty");
 let hubCategory="all";
 function applyHubFilter(){
  const query=(hubSearch?.value||"").trim().toLowerCase();
  let visible=0;
  hubCards.forEach(card=>{
   const categoryMatches=hubCategory==="all"||card.dataset.hubCategory===hubCategory;
   const searchMatches=!query||card.textContent.toLowerCase().includes(query);
   const show=categoryMatches&&searchMatches;
   card.hidden=!show;
   if(show)visible++;
  });
  hubFilters.forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.hubFilter===hubCategory)));
  if(hubCount)hubCount.textContent=visible+" concept"+(visible===1?"":"s");
  if(hubEmpty)hubEmpty.hidden=visible!==0;
 }
 hubFilters.forEach(button=>button.addEventListener("click",()=>{hubCategory=button.dataset.hubFilter;applyHubFilter();}));
 hubSearch?.addEventListener("input",applyHubFilter);

 const form=$("#larp-prompt-form"),output=$("#larp-prompt-output"),copy=$("#larp-copy-prompt"),status=$("#larp-prompt-status");
 let currentPrompt="";
 const defaultPromptOutput="Choose a persona, format, and fictional scenario.";
 function setPromptStatus(message,type=""){
  if(!status)return;
  status.textContent=message||"";
  status.dataset.type=type;
  status.classList.toggle("error",type==="error");
  status.classList.toggle("success",type==="success");
 }
 function invalidatePrompt(){
  currentPrompt="";
  if(copy)copy.disabled=true;
  if(output)output.textContent=defaultPromptOutput;
  setPromptStatus("Prompt inputs changed. Build the prompt again.");
 }
 form?.addEventListener("submit",event=>{
  event.preventDefault();
  const result=buildLarpPrompt({
   persona:$("#larp-persona")?.value||"creator",
   format:$("#larp-format")?.value||"short video",
   scenario:$("#larp-scenario")?.value||""
  });
  if(result.error){
   currentPrompt="";
   if(output)output.textContent=result.error;
   if(copy)copy.disabled=true;
   setPromptStatus("Keep the scenario fictional and do not impersonate someone without permission.","error");
   return;
  }
  currentPrompt=result.prompt;
  if(output)output.textContent=currentPrompt;
  if(copy)copy.disabled=false;
  setPromptStatus("Prompt built locally. No model request was made.","success");
 });
 form?.querySelectorAll("input,select,textarea").forEach(field=>{
  field.addEventListener("input",invalidatePrompt);
  field.addEventListener("change",invalidatePrompt);
 });
 copy?.addEventListener("click",async()=>{
  if(!currentPrompt||!output)return;
  try{
   if(!navigator.clipboard?.writeText)throw new Error("Clipboard unavailable");
   await navigator.clipboard.writeText(currentPrompt);
   setPromptStatus("Prompt copied to your clipboard.","success");
  }catch{
   const selection=window.getSelection(),range=document.createRange();range.selectNodeContents(output);selection?.removeAllRanges();selection?.addRange(range);
   setPromptStatus("Prompt selected. Press Ctrl/Cmd+C to copy.","error");
  }
 });

 const sessionForm=$("#larp-session-form"),sessionList=$("#larp-session-list"),sessionStatus=$("#larp-session-status"),sessionCount=$("#larp-session-count");
 const sessionFields={
  id:$("#larp-session-id"),name:$("#larp-session-name"),character:$("#larp-session-character"),goal:$("#larp-session-goal"),boundaries:$("#larp-session-boundaries"),safeWord:$("#larp-session-safe-word"),notes:$("#larp-session-notes")
 };
 let sessions=[],baseSessions=[],sessionRequest=0,sessionLifecycle=0,sessionSaving=false;
 const hasApi=()=>typeof window.aetherApi==="function"||typeof window.aetherApi?.request==="function";
 const workspaceActive=()=>document.body.classList.contains("workspace-active");
 const uid=()=>globalThis.crypto?.randomUUID?.()||`larp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
 function setSessionStatus(message,type=""){
  if(!sessionStatus)return;
  sessionStatus.textContent=message||"";
  sessionStatus.dataset.type=type;
  sessionStatus.classList.toggle("error",type==="error");
  sessionStatus.classList.toggle("success",type==="success");
 }
 async function request(path,options={}){
  const api=window.aetherApi;
  if(typeof api==="function")return api(path,options);
  if(typeof api?.request==="function")return api.request(path,options);
  const response=await fetch(path,{credentials:"same-origin",...options});
  const body=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error(body.error||`Request failed (${response.status})`);error.status=response.status;throw error;}
  return body;
 }
 function formatSessionDate(value){
  if(!value)return "Saved session";
  const date=new Date(value);
  return Number.isNaN(date.getTime())?"Saved session":`Updated ${date.toLocaleString()}`;
 }
 function renderSessions(){
  if(sessionCount)sessionCount.textContent=String(sessions.length);
  if(!sessionList)return;
  sessionList.replaceChildren();
  if(!sessions.length){
   const empty=document.createElement("p");empty.className="larp-empty";empty.textContent="No saved sessions yet.";sessionList.append(empty);return;
  }
  sessions.forEach(session=>{
   const card=document.createElement("article");card.className="larp-session-card";
   const copy=document.createElement("div");
   const title=document.createElement("h4");title.textContent=session.name||"Untitled session";
   const meta=document.createElement("p");meta.textContent=[session.character,session.goal].filter(Boolean).join(" · ")||"No scene details yet.";
   const updated=document.createElement("small");updated.textContent=formatSessionDate(session.updatedAt);
   copy.append(title,meta,updated);
   const actions=document.createElement("div");actions.className="larp-session-actions";
   const load=document.createElement("button");load.type="button";load.className="button button-quiet";load.textContent="Load";load.addEventListener("click",()=>loadSession(session.id));
   const remove=document.createElement("button");remove.type="button";remove.className="button button-quiet larp-delete";remove.textContent="Delete";remove.addEventListener("click",()=>{void deleteSession(session.id);});
   actions.append(load,remove);card.append(copy,actions);sessionList.append(card);
  });
 }
 function loadSession(id){
  if(sessionSaving)return;
  const session=sessions.find(item=>item.id===id);if(!session)return;
  for(const [key,field] of Object.entries(sessionFields))if(field&&key!=="id")field.value=session[key]||"";
  if(sessionFields.id)sessionFields.id.value=session.id;
  setSessionStatus("Editing saved session. Save to update it.");
  sessionFields.name?.focus();
 }
 function resetSessionForm(){
  sessionForm?.reset();
  if(sessionFields.id)sessionFields.id.value="";
 }
 async function loadSessions({resetForm=false}={}){
  if(!hasApi()||!workspaceActive()){
   setSessionStatus("Sign in to load and save sessions.","error");
   return;
  }
  const requestId=++sessionRequest,lifecycle=sessionLifecycle;
  setSessionStatus("Loading saved sessions…");
  try{
   const data=await request("/api/labs/state");
   if(requestId!==sessionRequest||lifecycle!==sessionLifecycle)return;
   const stored=Array.isArray(data?.state?.larpSessions)?data.state.larpSessions:[];
   sessions=stored.map(normalizeLarpSession).filter(session=>session.id).slice(0,20);
   baseSessions=sessions.map(session=>({...session}));
   if(resetForm)resetSessionForm();
   renderSessions();
   setSessionStatus(sessions.length?`${sessions.length} saved session${sessions.length===1?"":"s"} loaded from your account.`:"No saved sessions yet. Save your first plan.","success");
  }catch(error){
   if(requestId===sessionRequest&&lifecycle===sessionLifecycle)setSessionStatus(error.message||"Could not load sessions.","error");
  }
 }
 async function persistSessions(next){
  if(!hasApi()||!workspaceActive()){setSessionStatus("Sign in to save sessions to your account.","error");return false;}
  if(next.length>20){setSessionStatus("Remove a few saved sessions before saving again.","error");return false;}
  const requestId=++sessionRequest,lifecycle=sessionLifecycle;
  sessionSaving=true;setSessionStatus("Saving session…");
  try{
   const result=await request("/api/labs/collection",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({collection:"larpSessions",items:next,baseItems:baseSessions})});
   if(requestId!==sessionRequest||lifecycle!==sessionLifecycle)return false;
   const stored=Array.isArray(result?.state?.larpSessions)?result.state.larpSessions:next;
   sessions=stored.map(normalizeLarpSession).filter(session=>session.id).slice(0,20);
   baseSessions=sessions.map(session=>({...session}));
   renderSessions();
   return true;
  }catch(error){
   if(requestId!==sessionRequest||lifecycle!==sessionLifecycle)return false;
   if(error.status===409){
    await loadSessions({resetForm:true});
    if(lifecycle===sessionLifecycle)setSessionStatus("This session changed in another tab. Review the latest saved sessions and re-enter your changes.","error");
   }else setSessionStatus(error.message||"Could not save session.","error");
   return false;
  }finally{if(lifecycle===sessionLifecycle)sessionSaving=false;}
 }
 async function saveSession(event){
  event.preventDefault();
  if(sessionSaving)return;
  const required=["name","character","goal","boundaries","safeWord"];
  if(required.some(key=>!sessionFields[key]?.value.trim())){setSessionStatus("Complete the session name, character, goal, boundaries, and safe word before saving.","error");return;}
  const time=new Date().toISOString(),id=sessionFields.id?.value||uid();
  const existing=sessions.find(session=>session.id===id);
  const candidate={
   id,name:sessionFields.name.value,character:sessionFields.character.value,goal:sessionFields.goal.value,boundaries:sessionFields.boundaries.value,safeWord:sessionFields.safeWord.value,notes:sessionFields.notes?.value||"",
   createdAt:existing?.createdAt||time,updatedAt:time
  };
  const validated=validateLarpSession(candidate);
  if(validated.error){setSessionStatus(validated.error,"error");return;}
  const next=[...sessions.filter(session=>session.id!==id),validated.value];
  if(await persistSessions(next)){
   resetSessionForm();
   setSessionStatus("Session saved to your account.","success");
  }
 }
 async function deleteSession(id){
  const session=sessions.find(item=>item.id===id);if(!session||sessionSaving)return;
  if(!window.confirm(`Delete “${session.name||"this session"}”? This cannot be undone.`))return;
  const next=sessions.filter(item=>item.id!==id);
  if(await persistSessions(next)){
   if(sessionFields.id?.value===id)resetSessionForm();
   setSessionStatus("Session deleted from your account.","success");
  }
 }
 sessionForm?.addEventListener("submit",saveSession);
 $("#larp-session-reset")?.addEventListener("click",()=>{resetSessionForm();setSessionStatus("Form cleared.");});
 $("#larp-session-refresh")?.addEventListener("click",()=>{void loadSessions();});
 window.addEventListener("aether:workspace-ready",()=>{sessionLifecycle++;void loadSessions();});
 window.addEventListener("aether:workspace-hidden",()=>{
  sessionLifecycle++;sessionRequest++;sessionSaving=false;sessions=[];baseSessions=[];renderSessions();resetSessionForm();setSessionStatus("Sign in to load and save sessions.","error");
 });
 renderSessions();
 if(hasApi()&&workspaceActive())void loadSessions();else setSessionStatus("Sign in to load and save sessions.","error");

 applyFilter("all");
 applyHubFilter();
 activateTab("ai");
}
