const authView=document.querySelector("#auth-view"),workspaceView=document.querySelector("#workspace-view"),form=document.querySelector("#auth-form"),message=document.querySelector("#auth-message"),submit=document.querySelector("#submit"),submitLabel=document.querySelector("#submit-label"),password=document.querySelector("#password"),title=document.querySelector("#auth-title"),subtitle=document.querySelector("#auth-subtitle"),logoutButton=document.querySelector("#logout");
let mode="login",accessToken=null,currentConversation=null;
function showMessage(text,type="error"){message.textContent=text;message.className="message "+type;}
function setBusy(busy){submit.disabled=busy;submitLabel.textContent=busy?"Please wait…":mode==="login"?"Sign in securely":"Create my account";}
function setMode(next){mode=next;const login=mode==="login";document.querySelector("#login-tab").classList.toggle("active",login);document.querySelector("#register-tab").classList.toggle("active",!login);document.querySelector("#login-tab").setAttribute("aria-selected",String(login));document.querySelector("#register-tab").setAttribute("aria-selected",String(!login));title.textContent=login?"Welcome back.":"Create your account.";subtitle.textContent=login?"Sign in to continue to your workspace.":"Start building your private AI workspace.";password.autocomplete=login?"current-password":"new-password";showMessage("");setBusy(false);}
function showWorkspace(user){authView.classList.add("hidden");workspaceView.classList.remove("hidden");logoutButton.classList.remove("hidden");document.querySelector("#account-email").textContent=user.email;document.querySelector("#avatar").textContent=(user.email?.[0]||"A").toUpperCase();loadWorkspace();}
function showAuth(){accessToken=null;workspaceView.classList.add("hidden");authView.classList.remove("hidden");logoutButton.classList.add("hidden");}
let refreshPromise=null;
async function api(path,options={},retry=true){
 const headers={"Content-Type":"application/json",...(options.headers||{})};if(accessToken)headers.Authorization="Bearer "+accessToken;
 const response=await fetch(path,{...options,headers,credentials:"same-origin"});
 if(response.status===401&&retry&&path!=="/api/auth/refresh"&&path!=="/api/auth/login"&&path!=="/api/auth/register"){
  if(!refreshPromise)refreshPromise=fetch("/api/auth/refresh",{method:"POST",credentials:"same-origin"}).then(async r=>r.ok?await r.json():null).finally(()=>{refreshPromise=null;});
  const refreshed=await refreshPromise;
  if(refreshed?.accessToken){accessToken=refreshed.accessToken;return api(path,options,false);}
  showAuth();throw new Error("Your session expired. Please sign in again.");
 }
 if(response.status===204)return null;
 const data=await response.json().catch(()=>({error:"The server returned an unreadable response."}));
 if(!response.ok)throw new Error(data.error||"Request failed. Please try again.");
 return data;
}
async function restoreSession(){try{const data=await api("/api/auth/refresh",{method:"POST"});accessToken=data.accessToken;const profile=await api("/api/auth/me");showWorkspace(profile.user);}catch{showAuth();}}
function status(text,error=false){const el=document.querySelector("#chat-status");el.textContent=text;el.classList.toggle("error",error);}
function appendMessage(role,content,meta=""){const root=document.querySelector("#chat-messages");root.querySelector(".empty-chat")?.remove();const item=document.createElement("article");item.className="chat-message "+role;const who=document.createElement("strong");who.textContent=role==="user"?"You":"AETHER";const body=document.createElement("p");body.textContent=content;item.append(who,body);if(meta){const small=document.createElement("small");small.textContent=meta;item.append(small);}root.append(item);root.scrollTop=root.scrollHeight;}
async function loadProviders(){const data=await api("/api/providers"),root=document.querySelector("#provider-list");root.replaceChildren();for(const p of data.providers){const row=document.createElement("div");row.className="provider-row";const info=document.createElement("span"),name=document.createElement("strong"),state=document.createElement("small");name.textContent=p.label;state.textContent=p.connected?"Connected":"Not connected";info.append(name,state);row.append(info);if(p.connected){const remove=document.createElement("button");remove.type="button";remove.className="text-button";remove.textContent="Disconnect";remove.addEventListener("click",async()=>{try{await api("/api/providers/"+p.id,{method:"DELETE"});await loadProviders();}catch(e){document.querySelector("#provider-status").textContent=e.message;}});row.append(remove);}root.append(row);}}
async function loadConversations(){const data=await api("/api/conversations"),root=document.querySelector("#conversation-list");root.replaceChildren();if(!data.conversations.length){root.textContent="No conversations yet.";return;}for(const c of data.conversations){const row=document.createElement("div");row.className="conversation-row";const open=document.createElement("button");open.type="button";open.className="conversation-open";open.textContent=c.title;open.addEventListener("click",()=>openConversation(c.id));const del=document.createElement("button");del.type="button";del.className="text-button";del.textContent="×";del.addEventListener("click",async()=>{try{await api("/api/conversations/"+c.id,{method:"DELETE"});if(currentConversation===c.id)newConversation();await loadConversations();}catch(e){status(e.message,true);}});row.append(open,del);root.append(row);}}
async function loadUsage(){const u=await api("/api/usage");document.querySelector("#usage-label").textContent=u.unlimited?"Unlimited daily messages":"Usage information unavailable";}
async function loadCeo(){
 try{
  const profile=await api("/api/auth/me"),user=profile.user;
  const panel=document.querySelector("#ceo-panel"),claim=document.querySelector("#ceo-claim-form"),active=document.querySelector("#ceo-active");
  if(user.email.toLowerCase()==="aethermedia.business@gmail.com"&&user.role!=="ceo")claim.classList.remove("hidden");
  if(user.role==="ceo"){panel.classList.remove("hidden");claim.classList.add("hidden");active.classList.remove("hidden");}
 }catch(e){status(e.message,true);}
}
async function loadWorkspace(){try{await Promise.all([loadProviders(),loadConversations(),loadUsage(),loadJarvis(),loadCeo()]);}catch(e){status(e.message,true);}}
async function openConversation(id){try{const data=await api("/api/conversations/"+id);currentConversation=id;const root=document.querySelector("#chat-messages");root.replaceChildren();for(const m of data.messages)appendMessage(m.role,m.content,m.provider?m.provider+" · "+m.model:"");}catch(e){status(e.message,true);}}
function newConversation(){currentConversation=null;const root=document.querySelector("#chat-messages");root.innerHTML='<div class="empty-chat">Start a new conversation with AETHER.</div>';status("");}
document.querySelector("#login-tab").addEventListener("click",()=>setMode("login"));document.querySelector("#register-tab").addEventListener("click",()=>setMode("register"));
form.addEventListener("submit",async event=>{event.preventDefault();showMessage("");setBusy(true);const payload={email:form.elements.email.value.trim(),password:form.elements.password.value};try{const data=await api(mode==="login"?"/api/auth/login":"/api/auth/register",{method:"POST",body:JSON.stringify(payload)});accessToken=data.accessToken;showWorkspace(data.user);form.reset();}catch(error){showMessage(error.message);setBusy(false);}});
logoutButton.addEventListener("click",async()=>{try{await api("/api/auth/logout",{method:"POST"});}catch{}showAuth();setMode("login");showMessage("You have been signed out.","success");});
document.querySelector("#provider-form").addEventListener("submit",async event=>{event.preventDefault();const button=event.submitter,statusEl=document.querySelector("#provider-status"),apiKey=document.querySelector("#provider-key").value;button.disabled=true;statusEl.textContent="Saving encrypted provider connection…";try{await api("/api/providers",{method:"POST",body:JSON.stringify({provider:document.querySelector("#connect-provider").value,apiKey})});document.querySelector("#provider-key").value="";statusEl.textContent="Provider connected.";await loadProviders();}catch(e){statusEl.textContent=e.message;}finally{button.disabled=false;}});
document.querySelector("#chat-form").addEventListener("submit",async event=>{event.preventDefault();const input=document.querySelector("#chat-input"),button=document.querySelector("#send-chat"),messageText=input.value.trim();if(!messageText)return;const provider=document.querySelector("#provider-select").value,model=document.querySelector("#model-id").value.trim()||undefined;appendMessage("user",messageText);input.value="";button.disabled=true;status("AETHER is thinking…");try{const data=await api("/api/chat",{method:"POST",body:JSON.stringify({message:messageText,conversationId:currentConversation,provider,model})});currentConversation=data.conversationId;appendMessage("assistant",data.reply,data.provider+" · "+data.model);status("Response received.");await Promise.all([loadConversations(),loadUsage()]);}catch(e){status(e.message,true);}finally{button.disabled=false;input.focus();}});
document.querySelector("#new-chat").addEventListener("click",newConversation);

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
setMode("login");restoreSession();
