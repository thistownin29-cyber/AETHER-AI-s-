const $=(selector,root=document)=>root.querySelector(selector);
const $$=(selector,root=document)=>[...root.querySelectorAll(selector)];
const defaults={layout:"comfortable",theme:"midnight",accent:"mint",animations:true,sidebar:"expanded",widgets:["activity","providers","projects","recent"],defaultProvider:"auto",defaultModel:"",personality:"friendly",language:"en-US",voice:"",notifications:{briefings:false,productUpdates:false,security:true}};
const accents={mint:"#8df7c5",violet:"#b9a2ff",cyan:"#83d9ff",amber:"#ffd08a"};
let revision=0,accountId=null,currentPreferences={...defaults};
const status=(text,type="")=>{const node=$("#personalization-status");if(!node)return;node.textContent=text||"";node.dataset.type=type;};
const localWrite=(name,value)=>{try{const email=$("#account-email")?.textContent?.trim().toLowerCase();if(email)localStorage.setItem(`aether:${email}:preferences`,JSON.stringify(value));}catch{}};
function applyPreferences(preferences,{populate=false}={}){
 currentPreferences={...defaults,...preferences,notifications:{...defaults.notifications,...(preferences.notifications||{})}};
 const prefs=currentPreferences,root=document.documentElement,body=document.body;
 root.dataset.theme=prefs.theme;root.style.setProperty("--aether-accent",accents[prefs.accent]||accents.mint);root.style.setProperty("--aether-accent-rgb",prefs.accent==="violet"?"185,162,255":prefs.accent==="cyan"?"131,217,255":prefs.accent==="amber"?"255,208,138":"141,247,197");
 body.classList.toggle("compact-workspace",prefs.layout==="compact");body.classList.toggle("account-reduced-motion",!prefs.animations);body.classList.toggle("sidebar-collapsed",prefs.sidebar==="collapsed");
 const widgets=new Set(prefs.widgets);$$('[data-widget]').forEach(node=>node.classList.toggle("widget-hidden",!widgets.has(node.dataset.widget)));
 if(populate){
  const values={layout:prefs.layout,theme:prefs.theme,accent:prefs.accent,sidebar:prefs.sidebar,defaultProvider:prefs.defaultProvider,defaultModel:prefs.defaultModel,personality:prefs.personality,language:prefs.language,voice:prefs.voice};
  for(const [id,value] of Object.entries(values)){const field=$("#pref-"+id.replace(/[A-Z]/g,letter=>"-"+letter.toLowerCase()));if(field&&document.activeElement!==field&&value!==undefined)field.value=value;}
  const animation=$("#pref-animations");if(animation&&document.activeElement!==animation)animation.checked=prefs.animations;
  $$('input[name="pref-widgets"]').forEach(field=>{field.checked=widgets.has(field.value);});
  for(const [key,id] of Object.entries({briefings:"pref-notify-briefings",productUpdates:"pref-notify-productUpdates",security:"pref-notify-security"})){const field=$("#"+id);if(field&&document.activeElement!==field)field.checked=prefs.notifications[key]!==false;}
 }
 const provider=$("#provider-select"),model=$("#model-id");
 if(provider&&document.activeElement!==provider){const option=[...provider.options].find(item=>item.value===prefs.defaultProvider);if(option&&!option.disabled)provider.value=prefs.defaultProvider;else if(prefs.defaultProvider!=="auto"){provider.value="auto";status("Default provider is not connected; Auto remains active.","error");}}
 if(model&&document.activeElement!==model&&prefs.defaultModel)model.value=prefs.defaultModel;
 const jarvis=$("#jarvis-form");
 if(jarvis){for(const [name,value] of Object.entries({personality:prefs.personality,language:prefs.language.split("-")[0],locale:prefs.language,voiceId:prefs.voice})){const field=jarvis.elements.namedItem(name);if(field&&document.activeElement!==field)field.value=value;}}
 document.dispatchEvent(new CustomEvent("aether:personalization-applied",{detail:{preferences:prefs}}));
}
function readForm(){
 const value=id=>$("#"+id)?.value??"";
 const preferences={layout:value("pref-layout"),theme:value("pref-theme"),accent:value("pref-accent"),animations:$("#pref-animations")?.checked!==false,sidebar:value("pref-sidebar"),widgets:$$('input[name="pref-widgets"]:checked').map(field=>field.value),defaultProvider:value("pref-default-provider"),personality:value("pref-personality"),language:value("pref-language").trim(),voice:value("pref-voice").trim(),notifications:{briefings:$("#pref-notify-briefings")?.checked===true,productUpdates:$("#pref-notify-productUpdates")?.checked===true,security:$("#pref-notify-security")?.checked!==false}};
 if(value("pref-default-model").trim())preferences.defaultModel=value("pref-default-model").trim();
 return preferences;
}
async function syncAssistant(preferences){
 if(!window.aetherApi)return;
 const current=await window.aetherApi("/api/jarvis/preferences"),saved=current?.preferences||{};
 const payload={...saved,personality:preferences.personality,voiceId:preferences.voice,language:preferences.language.split("-")[0],locale:preferences.language};
 if(preferences.notifications.briefings!==undefined)payload.briefingEnabled=preferences.notifications.briefings;
 await window.aetherApi("/api/jarvis/preferences",{method:"PUT",body:JSON.stringify(payload)});
}
async function loadAccount(event){
 const request=++revision;accountId=event.detail?.user?.id||accountId;
 if(!window.aetherApi){status("Sign in to load account personalization.","error");return;}
 status("Loading account personalization…");
 try{
  const data=await window.aetherApi("/api/labs/state");if(request!==revision)return;
  const preferences={...defaults,...(data.state?.preferences||{}),notifications:{...defaults.notifications,...(data.state?.preferences?.notifications||{})}};
  applyPreferences(preferences,{populate:true});localWrite("preferences",preferences);status("Account personalization loaded.","success");
 }catch(error){if(request===revision)status(error.message,"error");}
}
$("#personalization-form")?.addEventListener("submit",async event=>{
 event.preventDefault();if(!window.aetherApi){status("Sign in before saving account personalization.","error");return;}
 const button=$("#personalization-save");button.disabled=true;status("Saving account personalization…");
 try{
  const preferences=readForm();const result=await window.aetherApi("/api/labs/preferences",{method:"PUT",body:JSON.stringify({preferences})});
  applyPreferences(result.state?.preferences||preferences,{populate:true});localWrite("preferences",result.state?.preferences||preferences);
  document.dispatchEvent(new CustomEvent("aether:account-preferences-updated",{detail:{state:result.state,preferences:result.state?.preferences||preferences}}));
  let assistantMessage="";
  try{await syncAssistant(result.state?.preferences||preferences);}catch(error){assistantMessage=" Display preferences saved, but the existing assistant preference sync could not complete: "+error.message;}
  status("Account personalization saved across sessions."+assistantMessage,assistantMessage?"error":"success");
 }catch(error){status(error.message,"error");}finally{button.disabled=false;}
});
window.addEventListener("aether:workspace-ready",loadAccount);
window.addEventListener("aether:workspace-hidden",()=>{revision++;accountId=null;document.documentElement.dataset.theme="midnight";document.body.classList.remove("account-reduced-motion","sidebar-collapsed","widget-hidden");$$('[data-widget]').forEach(node=>node.classList.remove("widget-hidden"));});
