const $=(selector,root=document)=>root.querySelector(selector);
const waitForApi=()=>new Promise(resolve=>{if(window.aetherApi)resolve(window.aetherApi);else document.addEventListener("aether:workspace-ready",()=>resolve(window.aetherApi),{once:true});});
let historyItems=[];
let historyRequest=0;
const status=(selector,text,type="")=>{const node=$(selector);if(!node)return;node.textContent=text||"";node.dataset.type=type;};
const make=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};

async function loadHistory(){
 const request=++historyRequest;
 status("#history-status","Loading conversations…");
 try{
  const api=await waitForApi();if(!api)throw new Error("Sign in to load conversation history.");
  const data=await api("/api/conversations");
  if(request!==historyRequest)return;
  historyItems=Array.isArray(data?.conversations)?data.conversations.filter(item=>item&&typeof item.id==="string"&&typeof item.title==="string"):[];
  renderHistory();status("#history-status",historyItems.length?`${historyItems.length} account conversation(s)`:"No conversations yet. Start a chat to create your first entry.","success");
 }catch(error){if(request===historyRequest){historyItems=[];renderHistory();status("#history-status",error.message,"error");}}
}
function renderHistory(){
 const root=$("#history-list");if(!root)return;
 const query=$("#history-search")?.value.trim().toLowerCase()||"";
 const items=historyItems.filter(item=>!query||item.title.toLowerCase().includes(query));
 root.replaceChildren();
 if(!items.length){root.append(make("p","muted",historyItems.length?"No conversations match this search.":"Your account history is empty."));return;}
 for(const item of items){
  const row=make("article","labs-list-item"),copy=make("div"),title=make("b","",item.title),meta=make("small","",item.updated_at?new Date(item.updated_at).toLocaleString():"Saved conversation"),open=make("button","button button-quiet","Open in Chat");
  open.type="button";open.addEventListener("click",()=>{window.aetherNavigate?.("chat-section");window.aetherOpenConversation?.(item.id);});
  copy.append(title,meta);row.append(copy,open);root.append(row);
 }
}
async function loadAutomations(){
 const root=$("#automation-list");if(!root)return;
 status("#automation-status","Loading saved workflows…");
 try{
  const api=await waitForApi();if(!api)throw new Error("Sign in to load workflows.");
  const data=await api("/api/labs/state"),workflows=Array.isArray(data?.state?.workflows)?data.state.workflows:[];
  root.replaceChildren();$("#automation-count").textContent=String(workflows.length);
  if(!workflows.length){root.append(make("p","muted","No workflows saved yet. Build and test one in Workflow Lab."));status("#automation-status","No saved workflows.","");return;}
  for(const workflow of workflows){
   const row=make("article","labs-list-item"),copy=make("div"),title=make("b","",workflow.name||"Untitled workflow"),description=make("p","",workflow.config?.action?`Action: ${workflow.config.action} · ${workflow.config.trigger||"manual"} trigger`:"Saved workflow"),open=make("button","button button-quiet","Open in Workflow Lab");
   open.type="button";open.dataset.workflowId=workflow.id||"";open.addEventListener("click",()=>{window.aetherNavigate?.("labs-section");document.querySelector('[data-labs-tab="workflow"]')?.click();document.dispatchEvent(new CustomEvent("aether:labs-open-workflow",{detail:{id:workflow.id}}));});
   copy.append(title,description);row.append(copy,open);root.append(row);
  }
  status("#automation-status","Saved workflows loaded from your account.","success");
 }catch(error){root.replaceChildren(make("p","muted","Workflows could not be loaded."));status("#automation-status",error.message,"error");}
}

$("#history-search")?.addEventListener("input",renderHistory);
$("#history-refresh")?.addEventListener("click",loadHistory);
window.addEventListener("aether:section-activated",event=>{const id=event.detail?.sectionId;if(id==="history-section")loadHistory();if(id==="automations-section")loadAutomations();const target=document.querySelector(`[data-labs-target="${event.detail?.labsTarget||""}"]`);if(target)target.click();});
document.addEventListener("click",event=>{const button=event.target.closest("[data-labs-target]");if(!button)return;const target=button.dataset.labsTarget;if(target)document.querySelector(`[data-labs-tab="${target}"]`)?.click();});
window.addEventListener("aether:workspace-hidden",()=>{
 historyRequest++;historyItems=[];
 $("#history-list")?.replaceChildren();status("#history-status","Sign in to load conversation history.");
 $("#automation-list")?.replaceChildren();$("#automation-count").textContent="0";status("#automation-status","Sign in to load saved workflows.");
});
