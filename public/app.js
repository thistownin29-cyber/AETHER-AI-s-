const authView=document.querySelector("#auth-view"),workspaceView=document.querySelector("#workspace-view"),form=document.querySelector("#auth-form"),message=document.querySelector("#auth-message"),submit=document.querySelector("#submit"),submitLabel=document.querySelector("#submit-label"),password=document.querySelector("#password"),title=document.querySelector("#auth-title"),subtitle=document.querySelector("#auth-subtitle"),logoutButton=document.querySelector("#logout");
let mode="login",accessToken=null,currentConversation=null,isSidebarOpen=false,historyRequest=0,chatRequest=0,conversationListRequest=0,historyLoad=null,authRevision=0;
function setSidebarOpen(open){const sidebar=document.querySelector("#chat-sidebar"),backdrop=document.querySelector("#sidebar-backdrop"),toggle=document.querySelector("#sidebar-toggle");if(!sidebar)return;const mobile=window.matchMedia("(max-width: 850px)").matches;isSidebarOpen=Boolean(open)&&mobile;const isOpen=isSidebarOpen;sidebar.classList.toggle("drawer-open",isOpen);backdrop?.classList.toggle("hidden",!isOpen);backdrop?.setAttribute("aria-hidden",String(!isOpen));backdrop?.setAttribute("tabindex",isOpen?"0":"-1");toggle?.setAttribute("aria-expanded",String(isOpen));toggle?.setAttribute("aria-label",isOpen?"Close navigation":"Open navigation");document.body.classList.toggle("sidebar-is-open",isOpen);if(isOpen){sidebar.scrollTop=0;document.querySelector("#sidebar-close")?.focus({preventScroll:true});}else if(mobile)toggle?.focus({preventScroll:true});}
function activateSection(sectionId){const allowed=["dashboard-section","chat-section","agents-section","projects-section","coding-section","library-section","connections-section","jarvis-section","settings-section","trading-section","intelligence-section","tools-directory-section","sports-section","video-gallery-section","roleplay-section","trends-section","owner-section","labs-section","automations-section","history-section"];if(!allowed.includes(sectionId))return;for(const id of allowed){const section=document.getElementById(id);if(section)section.classList.toggle("hidden",id!==sectionId);}document.body.classList.toggle("aether-chat-active",sectionId==="chat-section");document.querySelectorAll(".app-nav-item[data-section], .more-menu-item[data-section]").forEach(button=>{const active=button.dataset.section===sectionId;button.classList.toggle("active",active);if(active)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current");});document.querySelector("#more-menu")?.classList.add("hidden");document.querySelector("#more-toggle")?.setAttribute("aria-expanded","false");setSidebarOpen(false);document.body.classList.remove("model-sheet-open");document.querySelector("#sidebar-more-menu")?.classList.add("hidden");document.querySelector("#sidebar-more-toggle")?.setAttribute("aria-expanded","false");window.dispatchEvent(new CustomEvent("aether:section-activated",{detail:{sectionId}}));}
document.querySelectorAll("[data-section]").forEach(button=>button.addEventListener("click",()=>activateSection(button.dataset.section)));
document.querySelector("#more-toggle")?.addEventListener("click",()=>{const menu=document.querySelector("#more-menu");if(!menu)return;menu.classList.toggle("hidden");document.querySelector("#more-toggle").setAttribute("aria-expanded",String(!menu.classList.contains("hidden")));});
document.querySelector("#sidebar-toggle")?.addEventListener("click",()=>setSidebarOpen(!isSidebarOpen));
document.querySelector("#sidebar-close")?.addEventListener("click",()=>setSidebarOpen(false));
document.querySelector("#mobile-new-chat")?.addEventListener("click",()=>{newConversation();setSidebarOpen(false);document.querySelector("#chat-input")?.focus();});
document.querySelector("#model-sheet-toggle")?.addEventListener("click",()=>document.body.classList.add("model-sheet-open"));
document.querySelector("#model-sheet-backdrop")?.addEventListener("click",()=>document.body.classList.remove("model-sheet-open"));
document.querySelector("#model-sheet-close")?.addEventListener("click",()=>document.body.classList.remove("model-sheet-open"));
document.querySelector("#sidebar-more-toggle")?.addEventListener("click",()=>{const menu=document.querySelector("#sidebar-more-menu");if(!menu)return;menu.classList.toggle("hidden");document.querySelector("#sidebar-more-toggle").setAttribute("aria-expanded",String(!menu.classList.contains("hidden")));});
document.querySelector("#sidebar-backdrop")?.addEventListener("click",()=>setSidebarOpen(false));
document.addEventListener("keydown",event=>{if(event.key==="Escape"){document.body.classList.remove("model-sheet-open");setSidebarOpen(false);document.querySelector("#more-menu")?.classList.add("hidden");document.querySelector("#more-toggle")?.setAttribute("aria-expanded","false");document.querySelector("#sidebar-more-menu")?.classList.add("hidden");document.querySelector("#sidebar-more-toggle")?.setAttribute("aria-expanded","false");}});
window.addEventListener("resize",()=>{if(!window.matchMedia("(max-width: 850px)").matches)setSidebarOpen(false);});
function showMessage(text,type="error"){message.textContent=text;message.className="message "+type;}
function resetChatComposer(){const input=document.querySelector("#chat-input"),button=document.querySelector("#send-chat");if(input)input.readOnly=false;if(button)button.disabled=false;}
function setBusy(busy){submit.disabled=busy;submitLabel.textContent=busy?"Please wait…":mode==="login"?"Sign in securely":"Create my account";}
function setMode(next,{userInitiated=false}={}){if(userInitiated)authRevision++;mode=next;const login=mode==="login";document.querySelector("#login-tab").classList.toggle("active",login);document.querySelector("#register-tab").classList.toggle("active",!login);document.querySelector("#login-tab").setAttribute("aria-selected",String(login));document.querySelector("#register-tab").setAttribute("aria-selected",String(!login));title.textContent=login?"Welcome back.":"Create your account.";subtitle.textContent=login?"Sign in to continue to your workspace.":"Start building your private AI workspace.";password.autocomplete=login?"current-password":"new-password";showMessage("");setBusy(false);}
function updateAccountVerification(user){
 const label=document.querySelector("#account-verification"),button=document.querySelector("#verify-email");
 if(label)label.textContent=user.emailVerified?"Email verified":"Email not verified";
 if(button)button.hidden=Boolean(user.emailVerified);
}
function updateProfileTitle(user){
 const title=typeof user?.displayTitle==="string"&&user.displayTitle.trim()?user.displayTitle.trim():"Founder";
 const label=document.querySelector("#account-title");if(label)label.textContent=title;
 const input=document.querySelector("#settings-title");if(input&&document.activeElement!==input)input.value=title;
}
function showWorkspace(user){
 document.body.classList.add("workspace-active","aether-chat-active");authView.classList.add("hidden");workspaceView.classList.remove("hidden");logoutButton.classList.remove("hidden");
 document.body.dataset.accountId=user.id||"";document.querySelector("#account-email").textContent=user.email;document.querySelector("#avatar").textContent=(user.email?.[0]||"A").toUpperCase();updateProfileTitle(user);updateAccountVerification(user);
 conversationListRequest++;newConversation();window.dispatchEvent(new CustomEvent("aether:workspace-ready",{detail:{user}}));void loadWorkspace();
}
function showAuth(reason=""){
 authRevision++;
 document.body.classList.remove("workspace-active","model-sheet-open","sidebar-is-open","aether-chat-active");
 setSidebarOpen(false);accessToken=null;currentConversation=null;historyRequest++;chatRequest++;conversationListRequest++;resetChatComposer();
 window.dispatchEvent(new CustomEvent("aether:workspace-hidden"));
 workspaceView.classList.add("hidden");authView.classList.remove("hidden");logoutButton.classList.add("hidden");
 document.querySelector("#chat-status")?.replaceChildren();
 setMode("login");showMessage(reason);
}
let refreshPromise=null;
async function api(path,options={},retry=true,authToken=null){
 const headers={"Content-Type":"application/json",...(options.headers||{})},token=authToken||accessToken;if(token)headers.Authorization="Bearer "+token;
 const response=await fetch(path,{...options,headers,credentials:"same-origin"});
 const authEndpoint=path==="/api/auth/refresh"||path==="/api/auth/login"||path==="/api/auth/register"||path==="/api/auth/logout"||path==="/api/auth/password-reset/confirm"||path==="/api/auth/email-verification/confirm";
 if(response.status===401&&!authEndpoint&&!authToken){
  if(retry){
   if(!refreshPromise)refreshPromise=fetch("/api/auth/refresh",{method:"POST",credentials:"same-origin"}).then(async r=>r.ok?await r.json():null).catch(()=>null).finally(()=>{refreshPromise=null;});
   const refreshed=await refreshPromise;
   if(refreshed?.accessToken){accessToken=refreshed.accessToken;return api(path,options,false,authToken);}
  }
  const expiredMessage="Your session expired. Please sign in again.";
  showAuth(expiredMessage);
  throw new Error(expiredMessage);
 }
 if(response.status===204)return null;
 const data=await response.json().catch(()=>({error:"The server returned an unreadable response."}));
 if(!response.ok){const error=new Error(data.error||"Request failed. Please try again.");error.code=typeof data.code==="string"?data.code:undefined;error.status=response.status;throw error;}
 return data;
}
window.aetherApi=api;
async function restoreSession(){
 const revision=authRevision;
 try{
  const data=await api("/api/auth/refresh",{method:"POST"});
  if(revision!==authRevision)return;
  // Keep the refreshed token private to this restoration until the profile
  // request succeeds. A newer tab choice or login must never inherit it.
  const profile=await api("/api/auth/me",{headers:{Authorization:"Bearer "+data.accessToken}},true,data.accessToken);
  if(revision!==authRevision)return;
  accessToken=data.accessToken;
  showWorkspace(profile.user);
 }catch(error){
  if(revision!==authRevision)return;
  const reason=/invalid or expired|expired.*sign in/i.test(error?.message||"")?"Your session expired. Please sign in again.":"";
  showAuth(reason);
 }
}
function status(text,error=false){const el=document.querySelector("#chat-status");el.textContent=text;el.classList.toggle("error",error);}
function setCoreSetupVisible(visible,recovery=""){
 const button=document.querySelector("#chat-setup-link");if(!button)return;
 button.hidden=!visible;button.dataset.recovery=recovery;
 button.textContent=recovery==="billing"?"Configure AETHER Core · Auto ↗":recovery==="provider"?"Manage provider ↗":"Open free local setup ↗";
}
function appendMessage(role,content,meta="",sources=[]){const root=document.querySelector("#chat-messages");root.querySelector(".empty-chat")?.remove();const item=document.createElement("article");item.className="chat-message "+role;const who=document.createElement("strong");who.textContent=role==="user"?"You":"AETHER";let displayContent=content,resolvedSources=Array.isArray(sources)?sources:[];if(role==="assistant"){const parts=content.split(/\nSources\n/);if(parts.length>1){displayContent=parts.shift();if(!resolvedSources.length)resolvedSources=parts.join("\n").split("\n").map(line=>{const match=line.match(/^\[S\d+\]\s+(.+?)\s+—\s+(https:\/\/\S+)$/);return match?{title:match[1],url:match[2],provider:"source"}:null;}).filter(Boolean);}}const body=document.createElement("p");body.textContent=displayContent;item.append(who,body);if(meta){const small=document.createElement("small");small.textContent=meta;item.append(small);}if(role==="assistant"&&resolvedSources.length){const section=document.createElement("section");section.className="chat-sources";const heading=document.createElement("strong");heading.textContent="Research sources";section.append(heading);for(const source of resolvedSources){if(!source||typeof source.url!=="string")continue;try{const url=new URL(source.url);if(url.protocol!=="https:")continue;const link=document.createElement("a");link.href=url.toString();link.target="_blank";link.rel="noopener noreferrer";link.textContent=source.title+" · "+(source.provider||"source")+(source.publishedAt?" · "+source.publishedAt:"");section.append(link);}catch{}}if(section.childElementCount>1)item.append(section);}root.append(item);root.scrollTop=root.scrollHeight;return item;}
let providerDefaults={},modelCatalogRequest=0;
async function loadProviders(){const data=await api("/api/providers"),root=document.querySelector("#provider-list"),selector=document.querySelector("#provider-select");root.replaceChildren();providerDefaults={};for(const p of data.providers){providerDefaults[p.id]=p.defaultModel;const option=selector.querySelector('option[value="'+p.id+'"]');if(option)option.disabled=!p.connected;const row=document.createElement("div");row.className="provider-row";row.dataset.provider=p.id;row.dataset.connected=String(p.connected===true);const info=document.createElement("span"),name=document.createElement("strong"),state=document.createElement("small");name.textContent=p.label;state.textContent=(p.isNative||p.serverManaged)?(p.connected?"Model catalog reachable · server-managed":p.setupRequired?"Free local setup required · Ollama/vLLM":p.configured?"Model configured · host unreachable":"Independent model not configured"):p.connected?"Connected · permission active":p.hasKey?"Saved key · permission needed":"Not connected";info.append(name,state);row.append(info);if(p.hasKey){const remove=document.createElement("button");remove.type="button";remove.className="text-button";remove.textContent=p.connected?"Disconnect & revoke":"Remove saved key";remove.addEventListener("click",async()=>{try{await api("/api/providers/"+p.id,{method:"DELETE"});await loadProviders();}catch(e){document.querySelector("#provider-status").textContent=e.message;}});row.append(remove);}root.append(row);}if(selector.value!=="auto"&&selector.selectedOptions[0]?.disabled)selector.value="auto";if(selector.value!=="auto")loadModelCatalog(selector.value);}
async function loadConversations(){
 const request=++conversationListRequest,data=await api("/api/conversations"),root=document.querySelector("#conversation-list");
 if(request!==conversationListRequest)return;
 if(!Array.isArray(data?.conversations))throw new Error("The conversation list returned an invalid response. Please try again.");
 const conversations=data.conversations.filter(c=>c&&typeof c.id==="string"&&typeof c.title==="string");
 root.replaceChildren();
 if(!conversations.length){root.textContent="No conversations yet.";return;}
 for(const c of conversations){
  const row=document.createElement("div"),open=document.createElement("button"),actions=document.createElement("div");
  row.className="conversation-row";open.type="button";open.className="conversation-open";open.textContent=c.title;open.addEventListener("click",()=>openConversation(c.id));
  actions.className="conversation-actions";
  const rename=document.createElement("button"),exportButton=document.createElement("button"),del=document.createElement("button");
  rename.type="button";rename.className="text-button conversation-rename";rename.dataset.conversationId=c.id;rename.dataset.title=c.title;rename.textContent="Rename";rename.setAttribute("aria-label","Rename conversation "+c.title);
  exportButton.type="button";exportButton.className="text-button conversation-export";exportButton.dataset.conversationId=c.id;exportButton.textContent="Export";exportButton.setAttribute("aria-label","Export conversation "+c.title);
  del.type="button";del.className="text-button conversation-delete";del.textContent="×";del.setAttribute("aria-label","Delete conversation "+c.title);del.addEventListener("click",async()=>{try{await api("/api/conversations/"+c.id,{method:"DELETE"});if(currentConversation===c.id)newConversation();await loadConversations();}catch(e){status(e.message,true);}});
  actions.append(rename,exportButton,del);row.append(open,actions);root.append(row);
 }
}
window.aetherRefreshConversations=loadConversations;
window.aetherOpenConversation=openConversation;
window.aetherNavigate=activateSection;
window.aetherChatState=()=>({conversationId:currentConversation,provider:document.querySelector("#provider-select")?.value||"auto",model:document.querySelector("#model-id")?.value.trim()||undefined,mode:document.querySelector("#work-mode")?.value||"unified"});
window.aetherRestoreChatState=(state,loadHistory=true)=>{
 if(!state)return Promise.resolve(false);
 const providerSelect=document.querySelector("#provider-select"),modelInput=document.querySelector("#model-id"),modeSelect=document.querySelector("#work-mode");
 if(providerSelect&&state.provider&&[...providerSelect.options].some(option=>option.value===state.provider))providerSelect.value=state.provider;
 if(modelInput)modelInput.value=state.model||"";
 if(modeSelect&&state.mode&&[...modeSelect.options].some(option=>option.value===state.mode))modeSelect.value=state.mode;
 chatRequest++;resetChatComposer();historyRequest++;currentConversation=state.conversationId||null;
 const root=document.querySelector("#chat-messages");root.replaceChildren();root.innerHTML=loadHistory&&currentConversation?'<div class="empty-chat">Loading your saved draft context…</div>':'<div class="empty-chat">Start a new conversation with AETHER.</div>';
 if(!loadHistory||!currentConversation)return Promise.resolve(true);
 return openConversation(currentConversation);
};
async function loadUsage(){
 const u=await api("/api/usage"),used=Number(u.used||0),inFlight=Number(u.inFlight||0),dailyLimit=u.dailyLimit??null;
 const requestText=dailyLimit===null?`${used} completed today · no request cap`:`${used} / ${dailyLimit} requests today`;
 const costText=u.costLimitUsd!==null&&u.costLimitUsd!==undefined?` · est. $${Number(u.estimatedCostUsd||0).toFixed(4)} / $${Number(u.costLimitUsd).toFixed(2)}`:` · est. $${Number(u.estimatedCostUsd||0).toFixed(4)}`;
 document.querySelector("#usage-label").textContent=requestText+costText+(inFlight?` · ${inFlight} in flight`:"")+(u.softLimitReached?" · soft budget threshold reached":"");
 const budgetForm=document.querySelector("#budget-form");
 if(budgetForm&&!budgetForm.contains(document.activeElement)){
  budgetForm.elements.dailyRequestLimit.value=u.dailyLimit??"";
  budgetForm.elements.dailyCostLimitUsd.value=u.costLimitUsd??"";
  budgetForm.elements.hardLimit.checked=u.hardLimit!==false;
  budgetForm.elements.softLimitPercent.value=u.softLimitPercent||80;
 }
 const eventsRoot=document.querySelector("#usage-events");
 if(eventsRoot){
  eventsRoot.replaceChildren();
  const events=Array.isArray(u.events)?u.events:[];
  if(!events.length){const empty=document.createElement("p");empty.className="muted";empty.textContent="No completed usage events yet.";eventsRoot.append(empty);}
  for(const event of events.slice(0,5)){
   const row=document.createElement("div");row.className="delivery-row";
   row.textContent=`${event.provider||"provider"} · ${event.model||"model"} · ${Number(event.input_tokens||0)+Number(event.output_tokens||0)} tokens · est. $${Number(event.estimated_cost_usd||0).toFixed(6)} · ${event.latency_ms===null?"latency unavailable":Number(event.latency_ms)+" ms"}`;
   eventsRoot.append(row);
  }
 }
 return u;
}
async function loadCeo(){
 try{
  const profile=await api("/api/auth/me"),user=profile.user;
  updateProfileTitle(user);updateAccountVerification(user);
  const claimStatus=await api("/api/ceo/claim-status"),claimEligible=claimStatus.claimEligible===true;
  const panel=document.querySelector("#ceo-panel"),claim=document.querySelector("#ceo-claim-form"),active=document.querySelector("#ceo-active");
  if(claimEligible){claim.classList.remove("hidden");document.querySelector("#ceo-nav-item")?.classList.remove("hidden");document.querySelector("#ceo-more-item")?.classList.remove("hidden");}
  if(user.role==="ceo"){panel.classList.remove("hidden");claim.classList.add("hidden");active.classList.remove("hidden");document.querySelector("#ceo-nav-item")?.classList.remove("hidden");document.querySelector("#ceo-more-item")?.classList.remove("hidden");}
 }catch(e){status(e.message,true);}
}
async function loadWorkspace(){try{await Promise.all([loadProviders(),loadConversations(),loadUsage(),loadJarvis(),loadCeo(),loadResearchProviderStatus()]);}catch(e){status(e.message,true);}}
function openConversation(id){
 chatRequest++;resetChatComposer();currentConversation=id;
 const request=++historyRequest,root=document.querySelector("#chat-messages");root.replaceChildren();root.innerHTML='<div class="empty-chat">Loading conversation…</div>';
 const promise=(async()=>{
  try{
   const data=await api("/api/conversations/"+encodeURIComponent(id));
   if(request!==historyRequest)return false;
   if(!data?.conversation||!Array.isArray(data.messages))throw new Error("The conversation history returned an invalid response. Please try again.");
   const messages=data.messages.filter(m=>m&&(m.role==="user"||m.role==="assistant")&&typeof m.content==="string");
   currentConversation=id;root.replaceChildren();
   if(!messages.length)root.innerHTML='<div class="empty-chat">This conversation has no displayable messages.</div>';
   for(const m of messages)appendMessage(m.role,m.content,m.provider?m.provider+" · "+m.model:"");
   return true;
  }catch(e){if(request===historyRequest){currentConversation=null;status(e.message,true);}return false;}
 })();
 historyLoad={id,promise};
 promise.then(()=>{if(historyLoad?.promise===promise)historyLoad=null;},()=>{if(historyLoad?.promise===promise)historyLoad=null;});
 return promise;
}
window.aetherOpenConversation=openConversation;
function newConversation(){chatRequest++;historyRequest++;currentConversation=null;resetChatComposer();setCoreSetupVisible(false);const input=document.querySelector("#chat-input");if(input){input.value="";input.style.height="auto";}const root=document.querySelector("#chat-messages");root.innerHTML='<div class="empty-chat">Start a new conversation with AETHER.</div>';status("");}
document.querySelector("#login-tab").addEventListener("click",()=>setMode("login",{userInitiated:true}));document.querySelector("#register-tab").addEventListener("click",()=>setMode("register",{userInitiated:true}));
form.addEventListener("submit",async event=>{
 event.preventDefault();
 const revision=++authRevision,submittedMode=mode;
 showMessage("");setBusy(true);
 const payload={email:form.elements.email.value.trim(),password:form.elements.password.value};
 try{
  const data=await api(submittedMode==="login"?"/api/auth/login":"/api/auth/register",{method:"POST",body:JSON.stringify(payload)});
  if(revision!==authRevision)return;
  accessToken=data.accessToken;showWorkspace(data.user);form.reset();
 }catch(error){
  if(revision!==authRevision)return;
  showMessage(error.message);setBusy(false);
 }
});
logoutButton.addEventListener("click",async()=>{
 logoutButton.disabled=true;
 try{
  await api("/api/auth/logout",{method:"POST"});
  showAuth();setMode("login");showMessage("You have been signed out.","success");
 }catch{
  showMessage("Sign-out failed. Please try again.","error");
 }finally{logoutButton.disabled=false;}
});
document.querySelector("#profile-title-form")?.addEventListener("submit",async event=>{
 event.preventDefault();
 const form=event.currentTarget,button=form.querySelector("button[type=submit]"),input=form.elements.displayTitle,statusEl=document.querySelector("#profile-title-status");
 button.disabled=true;statusEl.textContent="Saving title…";statusEl.classList.remove("error");
 try{
  const data=await api("/api/auth/profile",{method:"PUT",body:JSON.stringify({displayTitle:input.value})});
  updateProfileTitle(data.user);statusEl.textContent="Personal title saved. AETHER will use it in chat context.";
 }catch(error){statusEl.textContent=error.message;statusEl.classList.add("error");}
 finally{button.disabled=false;}
});

function recoveryMessage(text,type="error"){const element=document.querySelector("#recovery-status");if(!element)return;element.textContent=text;element.className="message "+type;}
async function submitRecovery(form,path,payload){
 const button=form.querySelector('button[type="submit"]');if(button)button.disabled=true;recoveryMessage("Working securely…","");
 try{
  const data=await api(path,{method:"POST",body:JSON.stringify(payload)});recoveryMessage(data.message||"Recovery request completed.","success");form.reset();
  if(path==="/api/auth/password-reset/confirm")showMessage(data.message||"Password updated. Sign in with your new password.","success");
 }catch(error){recoveryMessage(error.message);}
 finally{if(button)button.disabled=false;}
}
document.querySelector("#password-reset-request-form")?.addEventListener("submit",event=>{event.preventDefault();const form=event.currentTarget;void submitRecovery(form,"/api/auth/password-reset",{email:form.elements.email.value.trim()});});
document.querySelector("#password-reset-confirm-form")?.addEventListener("submit",event=>{event.preventDefault();const form=event.currentTarget;void submitRecovery(form,"/api/auth/password-reset/confirm",{token:form.elements.token.value.trim(),password:form.elements.password.value});});
document.querySelector("#email-verification-confirm-form")?.addEventListener("submit",event=>{event.preventDefault();const form=event.currentTarget;void submitRecovery(form,"/api/auth/email-verification/confirm",{token:form.elements.token.value.trim()});});
document.querySelector("#verify-email")?.addEventListener("click",async event=>{const button=event.currentTarget,statusElement=document.querySelector("#verification-status");button.disabled=true;if(statusElement)statusElement.textContent="Sending verification email…";try{const data=await api("/api/auth/email-verification",{method:"POST",body:"{}"});if(statusElement)statusElement.textContent=data.message;}catch(error){if(statusElement)statusElement.textContent=error.message;}finally{button.disabled=false;}});
document.querySelector("#budget-form")?.addEventListener("submit",async event=>{
 event.preventDefault();const form=event.currentTarget,button=form.querySelector('button[type="submit"]'),statusElement=document.querySelector("#budget-status");button.disabled=true;statusElement.textContent="Saving budget…";
 const dailyRequestLimit=form.elements.dailyRequestLimit.value.trim(),dailyCostLimitUsd=form.elements.dailyCostLimitUsd.value.trim();
 try{
  await api("/api/usage/budget",{method:"PUT",body:JSON.stringify({dailyRequestLimit:dailyRequestLimit===""?null:Number(dailyRequestLimit),dailyCostLimitUsd:dailyCostLimitUsd===""?null:Number(dailyCostLimitUsd),hardLimit:form.elements.hardLimit.checked,softLimitPercent:Number(form.elements.softLimitPercent.value)})});
  statusElement.textContent="Budget saved. Hard limits apply before new model requests; estimates are not provider invoices.";await loadUsage();
 }catch(error){statusElement.textContent=error.message;}finally{button.disabled=false;}
});

document.querySelector("#provider-form")?.addEventListener("submit",async event=>{
 event.preventDefault();
 const providerForm=event.currentTarget,button=event.submitter||providerForm.querySelector('button[type="submit"]'),statusEl=document.querySelector("#provider-status"),keyInput=document.querySelector("#provider-key"),consentInput=document.querySelector("#provider-consent"),apiKey=keyInput.value;
 statusEl.classList.remove("error");
 try{
  if(!consentInput.checked){statusEl.textContent="Please review the disclosure and approve this provider connection.";statusEl.classList.add("error");return;}
  if(button)button.disabled=true;
  statusEl.textContent="Verifying key and recording your permission…";
  await api("/api/providers",{method:"POST",body:JSON.stringify({provider:document.querySelector("#connect-provider").value,apiKey,consent:true})});
  consentInput.checked=false;
  statusEl.textContent="Provider connected. Your permission is recorded and can be revoked at any time.";
  await loadProviders();
 }catch(error){statusEl.textContent=error.message;statusEl.classList.add("error");}
 finally{keyInput.value="";if(button)button.disabled=false;}
});
document.querySelector("#chat-form").addEventListener("submit",async event=>{
 event.preventDefault();
 const input=document.querySelector("#chat-input"),button=document.querySelector("#send-chat"),messageText=input.value.trim();
 if(!messageText||button.disabled)return;
 const conversationAtSubmit=currentConversation,historyRequestAtSubmit=historyRequest;
 const pendingHistory=historyLoad?.id===conversationAtSubmit?historyLoad.promise:null;
 if(pendingHistory){
  // Let the existing history render first, then append the new exchange. This
  // avoids cancelling the load and hiding earlier messages.
  input.readOnly=true;button.disabled=true;status("Loading conversation…");
  const loaded=await pendingHistory.catch(()=>false);
  if(historyRequest!==historyRequestAtSubmit){
   resetChatComposer();
   status("The conversation changed. Your message was not sent.",true);
   return;
  }
  if(!loaded||currentConversation!==conversationAtSubmit){
   if(!input.value)input.value=messageText;
   resizeComposer();resetChatComposer();
   status("The conversation could not be loaded. Your message is still in the composer.",true);
   return;
  }
 }
 const requestNumber=++chatRequest;historyRequest++;
 const requestState={conversationId:currentConversation,provider:document.querySelector("#provider-select").value,model:document.querySelector("#model-id").value.trim()||undefined,mode:document.querySelector("#work-mode").value};
 const submittedEvent=new CustomEvent("aether:chat-submitted",{detail:{...requestState,message:messageText}});
 window.dispatchEvent(submittedEvent);const draftId=submittedEvent.detail.draftId,idempotencyKey=submittedEvent.detail.idempotencyKey||draftId||(globalThis.crypto?.randomUUID?.()||`chat-${Date.now()}-${Math.random().toString(36).slice(2)}`);
 const pendingMessage=appendMessage("user",messageText);
 input.value="";input.readOnly=true;resizeComposer();button.disabled=true;
 status(requestState.mode==="deep"?"AETHER is drafting and checking your work…":"AETHER is thinking…");setCoreSetupVisible(false);
 try{
  let data;
  try{
   data=await api("/api/chat",{method:"POST",headers:{"Idempotency-Key":idempotencyKey},body:JSON.stringify({message:messageText,conversationId:requestState.conversationId,provider:requestState.provider,model:requestState.model,mode:requestState.mode})});
   if(!data||typeof data.conversationId!=="string"||typeof data.reply!=="string")throw new Error("AETHER returned an unreadable response. Please retry your saved message.");
  }catch(e){
   const isCurrent=requestNumber===chatRequest;
   if(isCurrent){pendingMessage.remove();if(!input.value){input.value=messageText;resizeComposer();}}
   const coreSetup=e.code==="AETHER_CORE_NOT_CONFIGURED"||e.code==="AETHER_CORE_UNREACHABLE";
   const billingRecovery=e.code==="PROVIDER_BILLING_EXHAUSTED";
   const providerRecovery=e.code==="PROVIDER_AUTH_FAILED"||e.code==="PROVIDER_RATE_LIMITED";
   if(isCurrent)setCoreSetupVisible(coreSetup||billingRecovery||providerRecovery,billingRecovery?"billing":providerRecovery?"provider":"");
   const failureEvent=new CustomEvent("aether:chat-failed",{detail:{...requestState,message:messageText,draftId,idempotencyKey}});
   window.dispatchEvent(failureEvent);
   if(isCurrent&&!failureEvent.detail.stale){
    const draftNote=failureEvent.detail.draftId?(failureEvent.detail.persistent?" Draft saved in this browser; use Retry saved message.":" Draft retained for this tab; browser storage could not save it."):"";
    status(e.message+draftNote+(coreSetup?" Open the free local setup panel below.":billingRecovery?" Open AETHER Core setup to use Auto, then retry your saved message.":providerRecovery?" Open AI Connections to review the provider.":""),true);
   }
   return;
  }
  const isCurrent=requestNumber===chatRequest;
  if(isCurrent)currentConversation=data.conversationId;
  // Generation succeeded, so clear the retry draft before doing display work.
  window.dispatchEvent(new CustomEvent("aether:chat-succeeded",{detail:{draftId,conversationId:data.conversationId}}));
  if(isCurrent){
   const researchResults=Array.isArray(data.research?.results)?data.research.results:[],liveSources=Array.isArray(data.liveData?.sources)?data.liveData.sources:[],providersUsed=Array.isArray(data.research?.providersUsed)?data.research.providersUsed:[];
   try{
    appendMessage("assistant",data.reply,(data.provider||"AETHER")+" · "+(data.model||"model")+(data.capability?.label?" · "+data.capability.label:"")+(providersUsed.length?" · Web research: "+providersUsed.join(", "):"")+(data.research?.invalidCitationCount?" · "+data.research.invalidCitationCount+" unsupported citation label(s) flagged":"")+(liveSources.length?" · Live data: "+[...new Set(liveSources.map(source=>source?.provider).filter(Boolean))].join(", "):""),researchResults);
    const budgetWarning=data.usage?.softLimitReached?" · Soft daily budget threshold reached.":"";
    const statusText=data.research?.error||(requestState.mode==="deep"?(data.qualityPass?"Deep Work complete · reviewed.":"Answer ready · review pass unavailable."):"Response received.");
    status(statusText+budgetWarning,requestState.mode==="deep"&&!data.qualityPass);
   }catch{status("The response was saved, but it could not be displayed. Open the conversation to reload it.",true);}
  }
  // A background reply can create a conversation even after the user changes
  // views, so refresh the sidebar independently of the current chat request.
  void Promise.all([loadConversations(),loadUsage()]).catch(()=>{});
 }finally{if(requestNumber===chatRequest){resetChatComposer();input.focus();}}
});
document.querySelector("#gateway-search-form")?.addEventListener("submit",async event=>{event.preventDefault();const query=document.querySelector("#gateway-search-query").value.trim(),button=event.submitter,statusEl=document.querySelector("#gateway-search-status"),root=document.querySelector("#gateway-search-results");if(!query)return;button.disabled=true;root.replaceChildren();statusEl.classList.remove("error");statusEl.textContent="Searching configured providers…";try{const data=await api("/api/research/search",{method:"POST",body:JSON.stringify({query,count:8})});statusEl.textContent="Found "+data.results.length+" unique sources · "+data.providersUsed.join(", ")+(data.failures.length?" · Some providers unavailable":"");for(const source of data.results){const row=document.createElement("article");row.className="research-result";const link=document.createElement("a");link.href=source.url;link.target="_blank";link.rel="noopener noreferrer";link.textContent=source.title;const snippet=document.createElement("p");snippet.textContent=source.snippet;const meta=document.createElement("small");meta.textContent=source.provider+" · "+(source.publishedAt||"Publication date unavailable")+" · Retrieved "+new Date(source.retrievedAt).toLocaleString();row.append(link,snippet,meta);root.append(row);}if(!data.results.length)statusEl.textContent="No usable sources returned. "+(data.failures.map(x=>x.provider+": "+x.message).join("; ")||"Try another query.");}catch(error){statusEl.textContent=error.message;statusEl.classList.add("error");}finally{button.disabled=false;}});
async function loadResearchProviderStatus(){const el=document.querySelector("#gateway-search-status");if(!el)return;try{const data=await api("/api/research/status"),free=data.providers.filter(x=>x.configured&&!x.requiresKey).map(x=>x.id),paid=data.providers.filter(x=>x.requiresKey&&x.configured).map(x=>x.id);el.textContent="Free research ready: "+(free.join(", ")||"none")+(paid.length?" · Optional API-key adapters: "+paid.join(", "):" · No paid search key required for these sources");}catch(error){el.textContent="Research provider status unavailable: "+error.message;}}

async function loadModelCatalog(provider){
 const request=++modelCatalogRequest;
 const input=document.querySelector("#model-id"),list=document.querySelector("#model-options"),label=document.querySelector(".module-model strong");
 const isCurrent=()=>request===modelCatalogRequest&&document.querySelector("#provider-select")?.value===provider;
 list.replaceChildren();input.value="";
 if(provider==="auto"){input.placeholder="Task-based model routing · AETHER Core";if(label)label.textContent="Automatic provider";return;}
 input.placeholder=provider==="aether"?"Automatic task model · optional override":provider==="nemotron"?"Choose a live Nemotron model":provider==="adnyeus"?"Adnyeus local text bridge":"Choose a live model";
 if(label)label.textContent="Loading "+provider+" models…";
 try{
  const data=await api("/api/providers/models?provider="+encodeURIComponent(provider));
  if(!isCurrent())return;
  if(!Array.isArray(data.models))throw new Error("The model catalog returned an invalid response.");
  for(const model of data.models){const option=document.createElement("option");option.value=model.id;option.label=model.name+(model.contextLength?" · "+Number(model.contextLength).toLocaleString()+" context":"");list.append(option);}
  if(provider==="nemotron")input.value=data.defaultModel&&data.models.some(model=>model.id===data.defaultModel)?data.defaultModel:"";
  else if(provider!=="aether")input.value=data.models.some(model=>model.id===providerDefaults[provider])?providerDefaults[provider]:(data.models[0]?.id||"");
  if(label)label.textContent=({openai:"OpenAI models",anthropic:"Claude models",gemini:"Gemini models",openrouter:"OpenRouter model library",aether:"AETHER Core · task-aware native models",nemotron:"Nemotron · live AETHER Core compatible models",adnyeus:"Adnyeus · local text-only bridge"}[provider]||provider);
 }catch(error){
  if(!isCurrent())return;
  if(label)label.textContent="Model catalog unavailable";
  if(provider!=="aether"&&provider!=="nemotron"&&provider!=="adnyeus"){const option=document.createElement("option");option.value=providerDefaults[provider]||"";option.label="Provider default (catalog unavailable)";list.append(option);}
 }
}
document.querySelector("#provider-select").addEventListener("change",event=>{
 const provider=event.target.value;
 loadModelCatalog(provider);
 // A failed draft must follow an explicit provider change. Otherwise Retry
 // restores the failed provider and its provider-specific model from storage.
 window.dispatchEvent(new CustomEvent("aether:chat-provider-changed",{detail:{provider,model:undefined}}));
});
document.querySelector("#topTrendsBtn")?.addEventListener("click",()=>activateSection("trends-section"));
document.querySelector("#closeTrendsBtn")?.addEventListener("click",()=>activateSection("chat-section"));
const composerInput=document.querySelector("#chat-input");
function resizeComposer(){if(!composerInput)return;composerInput.style.height="auto";composerInput.style.height=Math.min(composerInput.scrollHeight,140)+"px";}
composerInput?.addEventListener("input",resizeComposer);
composerInput?.addEventListener("keydown",event=>{if(event.key==="Enter"&&!event.shiftKey&&!event.isComposing){event.preventDefault();document.querySelector("#chat-form")?.requestSubmit();}});
document.querySelector("#chat-search")?.addEventListener("input",event=>{const q=event.target.value.trim().toLowerCase();document.querySelectorAll("#conversation-list .conversation-row").forEach(row=>{const title=row.querySelector(".conversation-open")?.textContent?.toLowerCase()||"";row.hidden=Boolean(q)&&!title.includes(q);});});
document.querySelector("#new-chat").addEventListener("click",newConversation);
document.querySelector("#chat-setup-link")?.addEventListener("click",event=>{
 const button=event.currentTarget,recovery=button.dataset.recovery,billing=recovery==="billing";
 setCoreSetupVisible(false);
 if(recovery==="provider"){
  activateSection("connections-section");
  document.querySelector("#connect-provider")?.focus();
  return;
 }
 activateSection("intelligence-section");
 if(billing){
  const selector=document.querySelector("#provider-select");
  if(selector){selector.value="auto";selector.dispatchEvent(new Event("change",{bubbles:true}));}
  // Also notify when Auto was already selected (including after a refresh),
  // so an older saved external-provider context cannot survive recovery.
  window.dispatchEvent(new CustomEvent("aether:chat-provider-changed",{detail:{provider:"auto",model:undefined}}));
 }
 const setup=document.querySelector("#aether-core-setup");
 if(setup){setup.open=true;setup.scrollIntoView({block:"start"});setup.querySelector("summary")?.focus({preventScroll:true});}
});

const jarvisForm=document.querySelector("#jarvis-form");
function setJarvisStatus(text,error=false){const el=document.querySelector("#jarvis-status");el.textContent=text;el.classList.toggle("error",error);}
async function loadJarvis(){
 if(!jarvisForm)return;
 const data=await api("/api/jarvis/preferences"),p=data.preferences;
 for(const [key,value] of Object.entries(p)){if(key==="categories"||key==="briefingDays")continue;const field=jarvisForm.elements.namedItem(key);if(!field)continue;if(field.type==="checkbox")field.checked=Boolean(value);else if(field.type!=="range")field.value=value;}
 jarvisForm.querySelectorAll('input[name="categories"]').forEach(el=>el.checked=p.categories.includes(el.value));
 jarvisForm.querySelectorAll('input[name="briefingDays"]').forEach(el=>el.checked=p.briefingDays.includes(Number(el.value)));
 document.querySelector("#speaking-rate-value").textContent=Number(p.speakingRate).toFixed(2)+"×";
 const consents=await api("/api/jarvis/consents"),root=document.querySelector("#jarvis-channels");root.replaceChildren();
 const labels={in_app:"In-app alerts",push:"Push notifications",email:"Email",sms:"Text messages",voice:"Phone calls"};
 for(const c of consents.channels){const row=document.createElement("div");row.className="consent-row";const info=document.createElement("span"),name=document.createElement("strong"),state=document.createElement("small");name.textContent=labels[c.channel];state.textContent=c.enabled?"Enabled by you":c.verified_at&&p.voiceProvider!=="twilio"?"Phone verified · select Twilio voice":c.verified_at?"Phone verified · calls off":c.channel==="in_app"?"Off":"Off · verification/provider setup required";info.append(name,state);row.append(info);
 const button=document.createElement("button");button.type="button";button.className="button button-quiet";button.textContent=c.enabled?"Turn off":c.channel==="in_app"?"Enable":"Unavailable";button.disabled=c.channel==="voice"?(!c.verified_at||p.voiceProvider!=="twilio"):c.channel!=="in_app"&&!c.enabled;button.addEventListener("click",async()=>{try{if(c.enabled)await api("/api/jarvis/consents/"+c.channel,{method:"DELETE"});else await api("/api/jarvis/consents/"+c.channel,{method:"POST",body:JSON.stringify({enabled:true})});await loadJarvis();}catch(e){setJarvisStatus(e.message,true);}});row.append(button);root.append(row);}
 const history=await api("/api/jarvis/deliveries"),feed=document.querySelector("#jarvis-deliveries");feed.replaceChildren();if(!history.deliveries.length){const empty=document.createElement("p");empty.className="muted";empty.textContent="No notifications or calls yet.";feed.append(empty);}else for(const item of history.deliveries){const line=document.createElement("div");line.className="delivery-row";const title=document.createElement("strong"),meta=document.createElement("small"),body=document.createElement("p");title.textContent=item.title;meta.textContent=item.channel+" · "+item.status+" · "+new Date(item.created_at).toLocaleString();body.textContent=item.body||"";line.append(title,meta,body);feed.append(line);}
}
jarvisForm?.addEventListener("submit",async event=>{
 event.preventDefault();const f=event.currentTarget,button=f.querySelector('button[type="submit"]');button.disabled=true;setJarvisStatus("Saving your private preferences…");
 const value=name=>f.elements.namedItem(name).value;
 const payload={assistantName:value("assistantName"),personality:value("personality"),customPersonality:value("customPersonality"),voiceProvider:value("voiceProvider"),voiceId:value("voiceId"),language:value("language"),locale:value("locale"),speakingRate:Number(value("speakingRate")),tone:value("tone"),timezone:value("timezone"),briefingEnabled:f.elements.briefingEnabled.checked,briefingTime:value("briefingTime"),briefingDays:[...f.querySelectorAll('input[name="briefingDays"]:checked')].map(x=>Number(x.value)),quietHoursEnabled:f.elements.quietHoursEnabled.checked,quietStart:value("quietStart"),quietEnd:value("quietEnd"),maxCallsPerDay:Number(value("maxCallsPerDay")),maxCallsPerWeek:Number(value("maxCallsPerWeek")),categories:[...f.querySelectorAll('input[name="categories"]:checked')].map(x=>x.value)};
 try{await api("/api/jarvis/preferences",{method:"PUT",body:JSON.stringify(payload)});setJarvisStatus("Settings saved. External calls and messages remain off until separately verified and connected.");}
 catch(e){setJarvisStatus(e.message,true);}finally{button.disabled=false;}
});
jarvisForm?.elements.speakingRate.addEventListener("input",event=>{document.querySelector("#speaking-rate-value").textContent=Number(event.target.value).toFixed(2)+"×";});


const phoneStatus=document.querySelector("#jarvis-phone-status");
function setPhoneStatus(text,error=false){if(phoneStatus){phoneStatus.textContent=text;phoneStatus.classList.toggle("error",error);}}
document.querySelector("#phone-verify-form")?.addEventListener("submit",async event=>{event.preventDefault();const button=event.submitter;button.disabled=true;setPhoneStatus("Requesting a verification code…");try{const result=await api("/api/jarvis/phone/verification",{method:"POST",body:JSON.stringify({phone:document.querySelector("#jarvis-phone").value.trim()})});setPhoneStatus(result.message);}catch(e){setPhoneStatus(e.message,true);}finally{button.disabled=false;}});
document.querySelector("#phone-confirm-form")?.addEventListener("submit",async event=>{event.preventDefault();const button=event.submitter;button.disabled=true;setPhoneStatus("Checking your verification code…");try{const result=await api("/api/jarvis/phone/verification/confirm",{method:"POST",body:JSON.stringify({code:document.querySelector("#jarvis-code").value.trim()})});setPhoneStatus(result.message);document.querySelector("#jarvis-code").value="";await loadJarvis();}catch(e){setPhoneStatus(e.message,true);}finally{button.disabled=false;}});
document.querySelector("#jarvis-test-call")?.addEventListener("click",async event=>{const button=event.currentTarget;if(!confirm("AETHER will place one real test call to your verified phone number. Carrier charges may apply. Continue?"))return;button.disabled=true;setPhoneStatus("Requesting your test call…");try{const result=await api("/api/jarvis/preview",{method:"POST",body:JSON.stringify({})});setPhoneStatus(result.message);await loadJarvis();}catch(e){setPhoneStatus(e.message,true);}finally{button.disabled=false;}});

document.querySelector("#ceo-claim-form")?.addEventListener("submit",async event=>{
 event.preventDefault();const form=event.currentTarget,button=form.querySelector("button"),statusEl=document.querySelector("#ceo-claim-status");button.disabled=true;statusEl.textContent="Securing owner access…";
 try{await api("/api/ceo/claim",{method:"POST",body:JSON.stringify({setupToken:form.elements.setupToken.value})});form.reset();form.classList.add("hidden");document.querySelector("#ceo-panel").classList.remove("hidden");document.querySelector("#ceo-active").classList.remove("hidden");statusEl.textContent="CEO access activated for this account.";}
 catch(e){statusEl.textContent=e.message;}finally{button.disabled=false;}
});
const recoveryParams=new URLSearchParams(location.search),resetToken=recoveryParams.get("reset"),verificationToken=recoveryParams.get("verify");
if(resetToken||verificationToken){
 const details=document.querySelector("#recovery-details");if(details)details.open=true;
 if(resetToken){const input=document.querySelector("#reset-token");if(input)input.value=resetToken;}
 if(verificationToken){const input=document.querySelector("#verification-token");if(input)input.value=verificationToken;}
}
setMode("login");restoreSession();
