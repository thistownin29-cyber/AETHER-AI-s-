import {buildPrompt,optimizePrompt,escapeHtml,highlightCode,evaluateWorkflowCondition} from "/labs-utils.js";

const $=(selector,root=document)=>root.querySelector(selector);
const $$=(selector,root=document)=>[...root.querySelectorAll(selector)];
const state={
 loaded:false,active:false,saving:false,loadRevision:0,detailsLoaded:false,detailsRequested:false,detailsLoading:null,state:{},models:[],providerInfo:[],connected:new Set(),catalogProvider:"aether",catalogRequest:0,
 knowledge:[],versions:[],selectedExperiment:null,selectedPromptA:"",selectedAgent:null,agentTestSignature:null,selectedCode:null,selectedWorkflow:null,objectUrls:[]
};
const uid=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
const now=()=>new Date().toISOString();
const collection=name=>Array.isArray(state.state?.[name])?state.state[name]:[];
const apiClient=()=>window.aetherApi;
const hasApi=()=>{const api=apiClient();return typeof api==="function"||typeof api?.request==="function";};
async function request(path,options={}){
 const api=apiClient();
 if(typeof api==="function")return api(path,options);
 if(typeof api?.request==="function")return api.request(path,options);
 const response=await fetch(path,{credentials:"same-origin",...options});
 const body=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(body.error||`Request failed (${response.status})`);
 return body;
}
async function waitForApi(){
 if(hasApi())return;
 await new Promise(resolve=>document.addEventListener("aether:workspace-ready",resolve,{once:true}));
 if(!hasApi())throw new Error("Sign in to use AETHER Labs.");
}
const show=(selector,message,type="")=>{
 const node=$(selector);if(!node)return;node.textContent=message||"";node.dataset.type=type;
 if(message)setTimeout(()=>{if(node.textContent===message)node.textContent="";},10000);
};
const setSync=value=>{const node=$("#labs-sync-state");if(node)node.textContent=value==="saved"?"ACCOUNT SYNC · SAVED":value==="error"?"ACCOUNT SYNC · ERROR":value==="saving"?"ACCOUNT SYNC · SAVING":"ACCOUNT SYNC · CHECKING";};
const empty=message=>`<p class="labs-empty">${escapeHtml(message)}</p>`;
const extractText=payload=>{
 for(const key of ["reply","message","response","result","text","content"])if(typeof payload?.[key]==="string")return payload[key];
 return JSON.stringify(payload||{},null,2);
};
const listItem=({id,title,description,meta,actions=[]})=>`<article class="labs-list-item"><div><b>${escapeHtml(title)}</b>${description?`<p>${escapeHtml(description)}</p>`:""}${meta?`<small>${escapeHtml(meta)}</small>`:""}</div><div class="labs-item-actions">${actions.map(action=>`<button class="button button-quiet" type="button" data-labs-action="${escapeHtml(action.action)}" data-id="${escapeHtml(id)}" data-name="${escapeHtml(action.name||"")}">${escapeHtml(action.label)}</button>`).join("")}</div></article>`;
const countIds={experiments:"#labs-experiment-count",prompts:"#labs-prompt-count",agents:"#labs-agent-count",visionSessions:"#labs-vision-count",codeProjects:"#labs-code-count",workflows:"#labs-workflow-count",workflowRuns:"#labs-workflow-run-count",audioSessions:"#labs-audio-count"};
function loadList(name,container,render){
 const items=collection(name),root=$(container);if(!root)return;
 root.innerHTML=items.length?items.map(render).join(""):empty(`No saved ${name.replace(/([A-Z])/g," $1").toLowerCase()} yet.`);
 const count=$(countIds[name]);if(count)count.textContent=String(items.length);
}
function renderAutomations(){
 const root=$("#automation-list");if(!root)return;
 const workflows=collection("workflows");$("#automation-count").textContent=String(workflows.length);
 root.innerHTML=workflows.length?workflows.map(item=>listItem({id:item.id,title:item.name||"Untitled workflow",description:item.config?.action?`Action: ${item.config.action} · ${item.config.trigger||"manual"} trigger`:"Saved workflow",actions:[{action:"open-workflow",label:"Open in Workflow Lab"}]})).join(""):empty("No workflows saved yet. Build and test one in Workflow Lab.");
}
function renderAll(){
 if(!state.loaded)return;
 loadList("experiments","#labs-experiment-list",item=>listItem({id:item.id,title:item.name||"Untitled experiment",description:item.prompt,meta:item.model?`${item.provider||"auto"} · ${item.model}`:new Date(item.createdAt).toLocaleString(),actions:[{action:"load-experiment",label:"Load"},{action:"delete-item",name:"experiments",label:"Delete"}]}));
 loadList("prompts","#labs-saved-prompts",item=>listItem({id:item.id,title:item.name,description:item.prompt,meta:`${item.versions?.length||1} version(s) · ${new Date(item.createdAt).toLocaleString()}`,actions:[{action:"load-prompt",label:"Open"},{action:"delete-item",name:"prompts",label:"Delete"}]}));
 loadList("agents","#labs-agent-list",item=>listItem({id:item.id,title:item.name,description:item.instructions,meta:`${item.personality} · ${item.style} · ${(item.tools||[]).join(", ")||"text only"}`,actions:[{action:"load-agent",label:"Open"},{action:"delete-item",name:"agents",label:"Delete"}]}));
 loadList("codeProjects","#labs-code-projects",item=>listItem({id:item.id,title:item.name,description:item.code?.slice(0,180),meta:`${item.language} · ${new Date(item.createdAt).toLocaleString()}`,actions:[{action:"load-code",label:"Open"},{action:"delete-item",name:"codeProjects",label:"Delete"}]}));
 loadList("workflows","#labs-workflow-list",item=>listItem({id:item.id,title:item.name,description:item.config?.input,meta:`${item.config?.trigger||"manual"} → ${item.config?.action||"chat"} · saved ${new Date(item.createdAt).toLocaleString()}`,actions:[{action:"load-workflow",label:"Open"},{action:"delete-item",name:"workflows",label:"Delete"}]}));
 loadList("workflowRuns","#labs-workflow-runs",item=>listItem({id:item.id,title:item.status==="success"?"Test completed":"Test failed",description:item.output?.slice(0,220),meta:`${item.workflowName||"Workflow"} · ${new Date(item.createdAt).toLocaleString()}`,actions:[{action:"delete-item",name:"workflowRuns",label:"Delete"}]}));
 loadList("visionSessions","#labs-vision-sessions",item=>listItem({id:item.id,title:item.name||"Vision session",description:`${item.images?.length||0} local image reference(s)`,meta:"Metadata only; image bytes are not stored on the server.",actions:[{action:"delete-item",name:"visionSessions",label:"Delete"}]}));
 loadList("audioSessions","#labs-audio-sessions",item=>listItem({id:item.id,title:item.name||"Transcript",description:item.transcript?.slice(0,180),meta:new Date(item.createdAt).toLocaleString(),actions:[{action:"load-transcript",label:"Open"},{action:"delete-item",name:"audioSessions",label:"Delete"}]}));
 renderAutomations();$("#labs-prompt-version-count").textContent=String(state.versions.length);
}
async function saveCollection(name,value,statusSelector="#labs-global-status"){
 if(!state.loaded)throw new Error("Account Labs state has not loaded.");
 if(state.saving)throw new Error("A Labs save is already in progress. Wait for it to finish.");
 const revision=state.loadRevision,previous=state.state,baseItems=collection(name);state.saving=true;setSync("saving");state.state={...state.state,[name]:value};
 try{
  const result=await request("/api/labs/collection",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({collection:name,items:value,baseItems})});
  if(revision!==state.loadRevision)return;
  state.state=result.state||state.state;setSync("saved");renderAll();show(statusSelector,"Saved to your account.","success");
 }catch(error){
  if(revision!==state.loadRevision)return;
  state.state=previous;setSync("error");
  if(error.status===409){try{const latest=await request("/api/labs/state");if(revision===state.loadRevision)state.state=latest.state||{};}catch{/* Keep the last known state if refresh is unavailable. */}}
  renderAll();show("#labs-global-status",error.message,"error");throw error;
 }finally{if(revision===state.loadRevision)state.saving=false;}
}

function renderProviderAvailability(){
 const select=$("#labs-provider");if(!select)return;
 for(const option of select.options){const id=option.value,available=id==="auto"?state.connected.has("aether"):state.connected.has(id);option.disabled=!available;}
 if(select.selectedOptions[0]?.disabled){const first=[...select.options].find(option=>!option.disabled);select.value=first?.value||"auto";}
 const submit=$("#labs-playground-form button[type=submit]");if(submit)submit.disabled=state.connected.size===0;
}
function renderModels(){
 const select=$("#labs-model");if(!select)return;
 const provider=$("#labs-provider")?.value||"auto",catalogProvider=provider==="auto"?"aether":provider;
 const models=state.models.filter(model=>model.provider===catalogProvider&&model.id);
 const current=select.value,options=[];
 if(catalogProvider==="aether")options.push('<option value="">Automatic task model</option>');else options.push('<option value="">Select a live model</option>');
 options.push(...models.map(model=>`<option value="${escapeHtml(model.id)}">${escapeHtml(model.name||model.id)}</option>`));
 select.innerHTML=options.join("");select.disabled=catalogProvider!=="aether"&&models.length===0;
 if(models.some(model=>model.id===current))select.value=current;else select.value="";
}
async function loadCatalog(provider){
 const catalogProvider=provider==="auto"?"aether":provider,requestId=++state.catalogRequest;state.catalogProvider=catalogProvider;
 const maxTokens=$("#labs-max-tokens");if(catalogProvider==="adnyeus"&&maxTokens&&Number(maxTokens.value)>512)maxTokens.value="512";
 if(!state.connected.has(catalogProvider)){state.models=[];renderModels();return;}
 try{
  const data=await request(`/api/providers/models?provider=${encodeURIComponent(catalogProvider)}`);
  if(requestId!==state.catalogRequest)return;
  state.models=Array.isArray(data?.models)?data.models.map(model=>({...model,provider:catalogProvider})):[];
  show("#labs-playground-status",`${state.models.length} live model(s) available from ${catalogProvider}.`,"success");
 }catch(error){if(requestId===state.catalogRequest){state.models=[];show("#labs-playground-status",error.message,"error");}}
 finally{if(requestId===state.catalogRequest)renderModels();}
}
async function loadProviders(revision=state.loadRevision){
 try{
  const data=await request("/api/providers");if(revision!==state.loadRevision)return;
  state.providerInfo=Array.isArray(data?.providers)?data.providers:[];
  state.connected=new Set(state.providerInfo.filter(provider=>provider.connected===true).map(provider=>provider.id));
  renderProviderAvailability();
  if(!state.connected.size)show("#labs-playground-status","No text provider is connected. Connect AETHER Core or a provider in AI Connections; local Labs tools remain available.","error");
  await loadCatalog($("#labs-provider")?.value||"auto");
 }catch(error){if(revision!==state.loadRevision)return;state.connected=new Set();renderProviderAvailability();show("#labs-playground-status",error.message,"error");}
}
function currentChatOptions(){
 const provider=$("#labs-provider")?.value||"auto",model=$("#labs-model")?.value||"",catalogProvider=provider==="auto"?"aether":provider;
 if(!state.connected.has(catalogProvider))throw new Error("The selected text provider is not connected. Choose a connected provider in AI Connections.");
 if(provider!=="auto"&&!model)throw new Error("Choose a model from the live catalog.");
 if(model&&!state.models.some(item=>item.provider===catalogProvider&&item.id===model))throw new Error("Choose a model from the current live catalog.");
 return {provider,model:model||undefined,temperature:Number($("#labs-temperature")?.value??.7),maxTokens:Number($("#labs-max-tokens")?.value||1024)};
}
async function runChat({message,system,temperature,maxTokens,provider="auto",model}){
 await waitForApi();if(!hasApi())throw new Error("Sign in to run an AI experiment.");
 const payload={message,provider,mode:"unified",...(system?{system}:{}),...(temperature!==undefined?{temperature}:{}),...(maxTokens!==undefined?{maxTokens}:{}),...(model?{model}:{})};
 return request("/api/chat",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":uid()},body:JSON.stringify(payload)});
}

async function loadKnowledge(revision=state.loadRevision){
 try{
  const data=await request("/api/knowledge");if(revision!==state.loadRevision)return;
  state.knowledge=Array.isArray(data?.notes)?data.notes:[];
  const select=$("#labs-agent-knowledge");if(select){const current=select.value;select.innerHTML='<option value="">No vault source</option>'+state.knowledge.map(item=>`<option value="${escapeHtml(item.id)}">${escapeHtml(item.title)}</option>`).join("");if(state.knowledge.some(item=>String(item.id)===current))select.value=current;}
  renderKnowledge();
 }catch(error){if(revision===state.loadRevision)show("#labs-knowledge-status",error.message,"error");}
}
function renderKnowledge(){
 const root=$("#labs-knowledge-list");if(!root)return;
 const query=$("#labs-knowledge-search")?.value.trim().toLowerCase()||"";
 const items=state.knowledge.filter(item=>!query||`${item.title} ${item.content}`.toLowerCase().includes(query));
 root.innerHTML=items.length?items.map(item=>`<label class="labs-list-item"><input type="radio" name="labs-knowledge-note" value="${escapeHtml(item.id)}"><div><b>${escapeHtml(item.title)}</b><p>${escapeHtml(String(item.content||"").slice(0,230))}</p></div></label>`).join(""):empty(items.length?"No matching notes.":"No Knowledge Vault notes yet. Import Markdown or text above.");
 if(items.length&&!root.querySelector('input[name="labs-knowledge-note"]:checked'))root.querySelector('input[name="labs-knowledge-note"]').checked=true;
}
const selectedKnowledge=()=>state.knowledge.find(item=>String(item.id)===String($('input[name="labs-knowledge-note"]:checked')?.value));
async function loadVoiceAvailability(revision=state.loadRevision){
 try{
  const [preferences,consents]=await Promise.all([request("/api/jarvis/preferences"),request("/api/jarvis/consents")]);if(revision!==state.loadRevision)return;
  const voice=consents?.channels?.find(channel=>channel.channel==="voice"),allowed=preferences?.preferences?.voiceProvider==="twilio"&&voice?.enabled===true&&Boolean(voice?.verified_at);
  const option=$("#labs-agent-voice-provider")?.querySelector('option[value="twilio"]');if(option){option.disabled=!allowed;option.textContent=allowed?"Twilio · verified voice":"Twilio · unavailable until verified";}
  const select=$("#labs-agent-voice-provider");if(select&&select.value==="twilio"&&!allowed)select.value="none";
 }catch{/* Voice availability is optional; text agents remain usable. */}
}

async function loadLabsDetails(){
 state.detailsRequested=true;
 if(!state.loaded)return state.detailsLoading||null;
 if(state.detailsLoaded||state.detailsLoading)return state.detailsLoading;
 const revision=state.loadRevision,loading=Promise.all([loadProviders(revision),loadKnowledge(revision),loadVoiceAvailability(revision)]).finally(()=>{
  if(revision!==state.loadRevision)return;
  state.detailsLoaded=true;if(state.detailsLoading===loading)state.detailsLoading=null;
 });
 state.detailsLoading=loading;
 return loading;
}
async function loadAccount(){
 const revision=++state.loadRevision;
 if(!hasApi()){show("#labs-global-status","Sign in to load your account Labs workspace.","error");return;}
 setSync("checking");
 try{
  const data=await request("/api/labs/state");if(revision!==state.loadRevision)return;
  state.state=data.state||{};state.loaded=true;setSync("saved");renderAll();
  if(state.active||state.detailsRequested)await loadLabsDetails();
 }catch(error){if(revision===state.loadRevision){state.loaded=false;setSync("error");show("#labs-global-status",error.message,"error");}}
}
function resetAccount(){
 state.loadRevision++;state.loaded=false;state.active=false;state.saving=false;state.detailsLoaded=false;state.detailsRequested=false;state.detailsLoading=null;state.catalogRequest++;state.state={};state.knowledge=[];state.models=[];state.providerInfo=[];state.connected=new Set();state.versions=[];state.selectedPromptA="";state.agentTestSignature=null;state.selectedExperiment=null;state.selectedAgent=null;state.selectedCode=null;state.selectedWorkflow=null;
 for(const url of state.objectUrls)URL.revokeObjectURL(url);state.objectUrls=[];window.speechSynthesis?.cancel();
 for(const selector of ["#labs-vision-preview","#labs-playground-result","#labs-agent-result","#labs-code-result","#labs-knowledge-result","#labs-workflow-result"])$(selector)?.replaceChildren();
 for(const selector of ["#labs-vision-files","#labs-knowledge-files","#labs-audio-file"]){const input=$(selector);if(input)input.value="";}
 $$("#labs-section form").forEach(form=>form.reset());
 $("#labs-agent-knowledge").innerHTML='<option value="">No vault source</option>';$("#labs-model").innerHTML='<option value="">Loading live models…</option>';$("#labs-workflow-agent").innerHTML='<option value="default">AETHER</option>';
 $$("#labs-section .chat-status").forEach(node=>{node.textContent="";node.dataset.type="";});
 renderAll();$$('.labs-list').forEach(root=>root.replaceChildren());for(const selector of Object.values(countIds)){const node=$(selector);if(node)node.textContent="0";}$("#automation-count").textContent="0";$("#labs-prompt-version-count").textContent="0";setSync("checking");
}
function setTab(name,focus=false){
 $$("[data-labs-tab]").forEach(button=>{const active=button.dataset.labsTab===name;button.setAttribute("aria-selected",String(active));button.tabIndex=active?0:-1;if(active&&focus)button.focus();});
 $$("[data-labs-panel]").forEach(panel=>{panel.hidden=panel.dataset.labsPanel!==name;});
}
async function loadExperiment(){
 const item=state.selectedExperiment;if(!item)return;
 $("#labs-prompt").value=item.prompt||"";$("#labs-system").value=item.system||"";$("#labs-provider").value=item.provider||"auto";$("#labs-temperature").value=item.temperature??.7;$("#labs-temperature-value").value=Number($("#labs-temperature").value).toFixed(1);$("#labs-max-tokens").value=String(item.maxTokens||1024);
 await loadCatalog($("#labs-provider").value);if(item.model&&[...$("#labs-model").options].some(option=>option.value===item.model))$("#labs-model").value=item.model;
}
function loadPrompt(){
 const item=collection("prompts").find(prompt=>String(prompt.id)===String(state.selectedPromptA));if(!item)return;
 $("#labs-prompt-a").value=item.prompt||"";$("#labs-prompt-b").value=item.prompt||"";$("#labs-prompt-goal").value=item.goal||"";$("#labs-prompt-audience").value=item.audience||"";$("#labs-prompt-context").value=item.context||"";$("#labs-prompt-constraints").value=item.constraints||"";state.versions=item.versions||[];renderAll();
}
function agentSignature(){
 return JSON.stringify({name:$("#labs-agent-name").value.trim(),personality:$("#labs-agent-personality").value,instructions:$("#labs-agent-instructions").value.trim(),tools:$$('input[name="labs-agent-tools"]:checked').map(input=>input.value),knowledge:$("#labs-agent-knowledge").value,memory:$("#labs-agent-memory").checked,style:$("#labs-agent-style").value,voiceProvider:$("#labs-agent-voice-provider").value,voiceId:$("#labs-agent-voice-id").value.trim()});
}
function loadAgent(){
 const item=collection("agents").find(agent=>String(agent.id)===String(state.selectedAgent));if(!item)return;
 $("#labs-agent-name").value=item.name||"";$("#labs-agent-personality").value=item.personality||"friendly";$("#labs-agent-instructions").value=item.instructions||"";$("#labs-agent-style").value=item.style||"structured";$("#labs-agent-memory").checked=Boolean(item.memory);$("#labs-agent-knowledge").value=item.knowledge||"";$("#labs-agent-voice-provider").value=item.voiceProvider||"none";$("#labs-agent-voice-id").value=item.voiceId||"";
 $$('input[name="labs-agent-tools"]').forEach(input=>{input.checked=(item.tools||[]).includes(input.value);});state.agentTestSignature=agentSignature();
}
function loadCode(){
 const item=collection("codeProjects").find(project=>String(project.id)===String(state.selectedCode));if(!item)return;
 $("#labs-code-project-name").value=item.name||"";$("#labs-code-language").value=item.language||"javascript";$("#labs-code-request").value=item.request||"";$("#labs-code-input").value=item.code||"";$("#labs-code-highlight").innerHTML=highlightCode(item.code);
}
function populateWorkflowAgents(){
 const select=$("#labs-workflow-agent");if(!select)return;const current=select.value;select.innerHTML='<option value="default">AETHER</option>'+collection("agents").map(agent=>`<option value="${escapeHtml(agent.id)}">${escapeHtml(agent.name)}</option>`).join("");if([...select.options].some(option=>option.value===current))select.value=current;
}
function loadWorkflow(){
 const item=collection("workflows").find(workflow=>String(workflow.id)===String(state.selectedWorkflow));if(!item)return;const config=item.config||{};populateWorkflowAgents();
 $("#labs-workflow-name").value=item.name||"";$("#labs-workflow-trigger").value=config.trigger||"manual";$("#labs-workflow-input").value=config.input||"";$("#labs-workflow-agent").value=config.agent||"default";$("#labs-workflow-condition").value=config.condition||"always";$("#labs-workflow-keyword").value=config.keyword||"";$("#labs-workflow-action").value=config.action||"chat";$("#labs-workflow-output").value=config.output||"text";
}

function bindEvents(){
 $$("[data-labs-tab]").forEach(button=>button.addEventListener("click",()=>setTab(button.dataset.labsTab)));
 $(".labs-tabs")?.addEventListener("keydown",event=>{if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;event.preventDefault();const tabs=$$("[data-labs-tab]"),current=tabs.findIndex(tab=>tab.getAttribute("aria-selected")==="true"),next=event.key==="Home"?0:event.key==="End"?tabs.length-1:(current+(event.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;setTab(tabs[next].dataset.labsTab,true);});
 $$(".labs-list").forEach(list=>list.addEventListener("click",async event=>{
  const button=event.target.closest("[data-labs-action]");if(!button)return;const {labsAction:action,id}=button.dataset;
  try{
   if(action==="delete-item"){const name=button.dataset.name;if(!confirm("Delete this saved Labs item?"))return;await saveCollection(name,collection(name).filter(item=>String(item.id)!==String(id)));}
   if(action==="load-experiment"){state.selectedExperiment=collection("experiments").find(item=>String(item.id)===String(id));await loadExperiment();}
   if(action==="load-prompt"){state.selectedPromptA=id;loadPrompt();}
   if(action==="load-agent"){state.selectedAgent=id;loadAgent();}
   if(action==="load-code"){state.selectedCode=id;loadCode();}
   if(action==="load-workflow"){state.selectedWorkflow=id;loadWorkflow();}
   if(action==="open-workflow"){state.selectedWorkflow=id;window.aetherNavigate?.("labs-section");setTab("workflow");loadWorkflow();}
   if(action==="load-transcript"){const item=collection("audioSessions").find(session=>String(session.id)===String(id));if(item)$("#labs-audio-transcript").value=item.transcript||"";}
  }catch(error){show("#labs-global-status",error.message,"error");}
 }));
 $("#labs-provider")?.addEventListener("change",event=>loadCatalog(event.target.value));
 $("#labs-temperature")?.addEventListener("input",event=>$("#labs-temperature-value").value=Number(event.target.value).toFixed(1));
 $("#labs-playground-form")?.addEventListener("submit",async event=>{
  event.preventDefault();const prompt=$("#labs-prompt").value.trim();if(!prompt)return show("#labs-playground-status","Write a prompt before running.","error");const button=event.submitter||$("#labs-playground-form button[type=submit]");button.disabled=true;show("#labs-playground-status","Running the selected experiment…");
  try{const options=currentChatOptions(),payload=await runChat({message:prompt,system:$("#labs-system").value.trim(),...options});$("#labs-playground-result").textContent=extractText(payload);show("#labs-playground-status","Experiment completed. Save it to keep the exact settings.","success");}catch(error){show("#labs-playground-status",error.message,"error");}finally{button.disabled=false;renderProviderAvailability();}
 });
 $("#labs-save-experiment")?.addEventListener("click",async()=>{if(!$("#labs-prompt").value.trim())return show("#labs-playground-status","Write a prompt before saving.","error");try{await saveCollection("experiments",[{id:uid(),name:$("#labs-prompt").value.trim().slice(0,60),prompt:$("#labs-prompt").value.trim(),system:$("#labs-system").value.trim(),provider:$("#labs-provider").value,model:$("#labs-model").value,temperature:Number($("#labs-temperature").value),maxTokens:Number($("#labs-max-tokens").value),createdAt:now()},...collection("experiments")].slice(0,50),"#labs-playground-status");}catch(error){show("#labs-playground-status",error.message,"error");}});

 const promptFields=()=>({goal:$("#labs-prompt-goal").value,audience:$("#labs-prompt-audience").value,context:$("#labs-prompt-context").value,constraints:$("#labs-prompt-constraints").value});
 $("#labs-prompt-form")?.addEventListener("submit",event=>{event.preventDefault();if(!$("#labs-prompt-goal").value.trim())return show("#labs-prompt-status","Describe the goal to build a prompt.","error");$("#labs-prompt-a").value=buildPrompt(promptFields(),$("#labs-prompt-template").value);state.versions=[{id:uid(),version:"A",prompt:$("#labs-prompt-a").value,createdAt:now()},...state.versions].slice(0,20);renderAll();show("#labs-prompt-status","Version A built locally. Review it before testing.","success");});
 $("#labs-optimize-prompt")?.addEventListener("click",()=>{const source=$("#labs-prompt-a").value.trim()||$("#labs-prompt-b").value.trim();if(!source)return show("#labs-prompt-status","Build or paste prompt A first.","error");$("#labs-prompt-b").value=optimizePrompt(source);state.versions=[{id:uid(),version:"B",prompt:$("#labs-prompt-b").value,createdAt:now()},...state.versions].slice(0,20);renderAll();show("#labs-prompt-status","Version B optimized locally. Compare both responses.","success");});
 $("#labs-save-prompt")?.addEventListener("click",async()=>{const a=$("#labs-prompt-a").value.trim(),b=$("#labs-prompt-b").value.trim();if(!a&&!b)return show("#labs-prompt-status","Build or paste a prompt first.","error");const versions=state.versions.length?state.versions:[{id:uid(),version:"A",prompt:a,createdAt:now()},...(b?[{id:uid(),version:"B",prompt:b,createdAt:now()}]:[])];try{await saveCollection("prompts",[{id:uid(),name:$("#labs-prompt-goal").value.trim().slice(0,60)||"Untitled prompt",...promptFields(),prompt:a,versions,createdAt:now()},...collection("prompts")].slice(0,50),"#labs-prompt-status");}catch(error){show("#labs-prompt-status",error.message,"error");}});
 $("#labs-compare-prompts")?.addEventListener("click",async()=>{const a=$("#labs-prompt-a").value.trim(),b=$("#labs-prompt-b").value.trim();if(!a||!b)return show("#labs-prompt-status","Provide both versions before comparing.","error");if(a===b)return show("#labs-prompt-status","Create a distinct version B before comparing.","error");show("#labs-prompt-status","Running both prompts with the same provider path…");$("#labs-comparison-a").textContent="Running…";$("#labs-comparison-b").textContent="Running…";try{const options=currentChatOptions(),[first,second]=await Promise.all([runChat({message:a,...options}),runChat({message:b,...options})]);$("#labs-comparison-a").textContent=extractText(first);$("#labs-comparison-b").textContent=extractText(second);show("#labs-prompt-status","Comparison complete. Review responses manually; no quality score is inferred.","success");}catch(error){$("#labs-comparison-a").textContent="Test unavailable.";$("#labs-comparison-b").textContent="Test unavailable.";show("#labs-prompt-status",error.message,"error");}});

 $("#labs-agent-form")?.addEventListener("input",()=>{state.agentTestSignature=null;});
 $("#labs-test-agent")?.addEventListener("click",async()=>{if(!$("#labs-agent-name").value.trim()||!$("#labs-agent-instructions").value.trim())return show("#labs-agent-status","Agent name and instructions are required.","error");const signature=agentSignature();show("#labs-agent-status","Testing through a real chat request…");try{const options=currentChatOptions(),instructions=`Agent name: ${$("#labs-agent-name").value.trim()}\nPersonality: ${$("#labs-agent-personality").value}\nResponse style: ${$("#labs-agent-style").value}\nInstructions: ${$("#labs-agent-instructions").value.trim()}\nSelected tools are permissions only; no autonomous tool action is performed during this test.`;const payload=await runChat({message:"Test this agent with a short greeting and explain its boundaries.",system:instructions,...options});$("#labs-agent-result").textContent=extractText(payload);state.agentTestSignature=signature;show("#labs-agent-status","Agent test completed. You can now save this exact configuration.","success");}catch(error){state.agentTestSignature=null;show("#labs-agent-status",error.message,"error");}});
 $("#labs-agent-form")?.addEventListener("submit",async event=>{event.preventDefault();if(state.agentTestSignature!==agentSignature())return show("#labs-agent-status","Test this exact agent configuration before saving it.","error");const signature=agentSignature(),existing=collection("agents").find(agent=>String(agent.id)===String(state.selectedAgent));try{const agent={id:existing?.id||uid(),name:$("#labs-agent-name").value.trim(),personality:$("#labs-agent-personality").value,instructions:$("#labs-agent-instructions").value.trim(),tools:$$('input[name="labs-agent-tools"]:checked').map(input=>input.value),knowledge:$("#labs-agent-knowledge").value,memory:$("#labs-agent-memory").checked,style:$("#labs-agent-style").value,voiceProvider:$("#labs-agent-voice-provider").value,voiceId:$("#labs-agent-voice-id").value.trim(),testedAt:existing?.testedAt||now(),createdAt:existing?.createdAt||now()};await saveCollection("agents",[agent,...collection("agents").filter(item=>String(item.id)!==String(agent.id))].slice(0,50),"#labs-agent-status");state.selectedAgent=agent.id;}catch(error){show("#labs-agent-status",error.message,"error");}});

 $("#labs-vision-files")?.addEventListener("change",event=>{
  for(const url of state.objectUrls)URL.revokeObjectURL(url);state.objectUrls=[];const files=[...event.target.files];
  if(files.length>6||files.some(file=>!file.type.startsWith("image/")||file.size>5*1024*1024)){event.target.value="";$("#labs-vision-preview").replaceChildren();return show("#labs-vision-status","Choose up to six image files, each 5 MB or smaller.","error");}
  $("#labs-vision-preview").innerHTML=files.map(file=>{const url=URL.createObjectURL(file);state.objectUrls.push(url);return `<figure><img src="${url}" alt="Local preview ${escapeHtml(file.name)}"><figcaption>${escapeHtml(file.name)} · ${escapeHtml(file.type)} · ${(file.size/1024).toFixed(1)} KB</figcaption></figure>`;}).join("");show("#labs-vision-status",`${files.length} local image(s) selected. Nothing uploaded.`,"success");
 });
 $("#labs-save-vision-session")?.addEventListener("click",async()=>{if(!$("#labs-vision-files").files.length)return show("#labs-vision-status","Choose local images before saving session metadata.","error");try{await saveCollection("visionSessions",[{id:uid(),name:$("#labs-vision-session-name").value.trim()||"Vision session",images:[...$("#labs-vision-files").files].map(file=>({name:file.name,type:file.type,size:file.size})),createdAt:now()},...collection("visionSessions")].slice(0,50),"#labs-vision-status");}catch(error){show("#labs-vision-status",error.message,"error");}});

 const populateVoices=()=>{const select=$("#labs-audio-voice");if(!select)return;const voices=window.speechSynthesis?.getVoices?.()||[];if(!voices.length)return;select.innerHTML='<option value="">System default</option>'+voices.map((voice,index)=>`<option value="${index}">${escapeHtml(voice.name)} · ${escapeHtml(voice.lang)}</option>`).join("");};
 populateVoices();window.speechSynthesis?.addEventListener?.("voiceschanged",populateVoices);
 $("#labs-audio-rate")?.addEventListener("input",event=>$("#labs-audio-rate-value").value=Number(event.target.value).toFixed(1));$("#labs-audio-pitch")?.addEventListener("input",event=>$("#labs-audio-pitch-value").value=Number(event.target.value).toFixed(1));
 $("#labs-audio-speak")?.addEventListener("click",()=>{if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return show("#labs-audio-status","Browser speech synthesis is unavailable on this device.","error");if(!$("#labs-audio-text").value.trim())return show("#labs-audio-status","Enter text to speak.","error");window.speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance($("#labs-audio-text").value.trim());utterance.rate=Number($("#labs-audio-rate").value);utterance.pitch=Number($("#labs-audio-pitch").value);const voice=(window.speechSynthesis.getVoices()||[])[Number($("#labs-audio-voice").value)];if(voice)utterance.voice=voice;utterance.onstart=()=>show("#labs-audio-status","Speaking with the device voice.","success");utterance.onerror=event=>show("#labs-audio-status",event.error||"Speech could not be played.","error");window.speechSynthesis.speak(utterance);});
 $("#labs-audio-stop")?.addEventListener("click",()=>window.speechSynthesis?.cancel());
 $("#labs-audio-file")?.addEventListener("change",event=>{const file=event.target.files[0];$("#labs-audio-file-meta").textContent=file?`${file.name} · ${file.type||"unknown type"} · ${(file.size/1024).toFixed(1)} KB. Local metadata only; no upload.`:"No audio file selected. Files are not uploaded.";});
 $("#labs-save-transcript")?.addEventListener("click",async()=>{if(!$("#labs-audio-transcript").value.trim())return show("#labs-audio-status","Enter a transcript first.","error");try{await saveCollection("audioSessions",[{id:uid(),name:`Transcript ${collection("audioSessions").length+1}`,transcript:$("#labs-audio-transcript").value.trim(),createdAt:now()},...collection("audioSessions")].slice(0,50),"#labs-audio-status");}catch(error){show("#labs-audio-status",error.message,"error");}});

 const updateCodePreview=()=>{$("#labs-code-highlight").innerHTML=highlightCode($("#labs-code-input").value);};$("#labs-code-input")?.addEventListener("input",updateCodePreview);$("#labs-code-language")?.addEventListener("change",updateCodePreview);
 const codeAction=async mode=>{
  const code=$("#labs-code-input").value,requestText=$("#labs-code-request").value.trim();if(mode!=="generate"&&!code.trim())return show("#labs-code-status","Paste code or generate code first.","error");if(code.length>10000)return show("#labs-code-status","AI code actions are limited to 10,000 characters. Save the project without AI processing instead.","error");
  show("#labs-code-status",`Requesting a real ${mode}…`);
  try{const options=currentChatOptions(),message=mode==="generate"?`Generate code for: ${requestText||$("#labs-code-project-name").value.trim()||"the requested project"}. Language: ${$("#labs-code-language").value}. Return only the implementation and brief usage notes.`:`${mode.toUpperCase()} REQUEST\nLanguage: ${$("#labs-code-language").value}\nRequest: ${requestText||"Review the supplied code"}\n\nCode:\n${code}\n\nDo not execute the code. Return ${mode==="debug"?"likely defects, security issues, and concrete fixes":"a useful explanation and concrete next steps"}.`;const payload=await runChat({message,system:"You are a careful programming assistant. Never claim code was run or tests passed unless the user supplied real results.",...options});$("#labs-code-result").textContent=extractText(payload);show("#labs-code-status","Code assistance completed; no code was executed by the server.","success");}catch(error){show("#labs-code-status",error.message,"error");}
 };
 $("#labs-code-explain")?.addEventListener("click",()=>codeAction("explain"));$("#labs-code-review")?.addEventListener("click",()=>codeAction("review"));$("#labs-code-debug")?.addEventListener("click",()=>codeAction("debug"));$("#labs-code-generate")?.addEventListener("click",()=>codeAction("generate"));
 $("#labs-code-save")?.addEventListener("click",async()=>{if(!$("#labs-code-project-name").value.trim())return show("#labs-code-status","Name the project before saving.","error");try{const existing=collection("codeProjects").find(project=>String(project.id)===String(state.selectedCode)),project={id:existing?.id||uid(),name:$("#labs-code-project-name").value.trim(),language:$("#labs-code-language").value,request:$("#labs-code-request").value.trim(),code:$("#labs-code-input").value,createdAt:existing?.createdAt||now()};await saveCollection("codeProjects",[project,...collection("codeProjects").filter(item=>String(item.id)!==String(project.id))].slice(0,50),"#labs-code-status");state.selectedCode=project.id;}catch(error){show("#labs-code-status",error.message,"error");}});

 $("#labs-knowledge-search")?.addEventListener("input",renderKnowledge);
 $("#labs-knowledge-files")?.addEventListener("change",async event=>{
  const files=[...event.target.files];if(!files.length)return;show("#labs-knowledge-status",`Importing ${files.length} file(s) into your owner-scoped vault…`);
  try{for(const file of files){if(file.size>500000)throw new Error(`${file.name} exceeds 500 KB.`);if(!/\.(md|markdown|txt)$/i.test(file.name)&&!["text/markdown","text/plain"].includes(file.type))throw new Error(`${file.name} must be Markdown or plain text.`);const text=(await file.text()).trim();if(!text||text.length>8000)throw new Error(`${file.name} must contain 1–8,000 characters.`);await request("/api/knowledge",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:file.name.replace(/\.[^.]+$/,"").slice(0,100)||"Imported note",content:text})});}await loadKnowledge();show("#labs-knowledge-status",`${files.length} file(s) imported into Knowledge Vault.`,"success");}catch(error){show("#labs-knowledge-status",error.message,"error");}
 });
 const askKnowledge=async mode=>{
  const item=selectedKnowledge(),question=$("#labs-knowledge-question").value.trim();if(!item)return show("#labs-knowledge-status","Create or select a Knowledge Vault note first.","error");if(!question)return show("#labs-knowledge-status","Enter a question or extraction request.","error");if(!$("#labs-knowledge-consent").checked)return show("#labs-knowledge-status","Provider consent is required before AI uses the note.","error");
  show("#labs-knowledge-status",`Sending the selected note and ${mode} request with explicit consent…`);
  try{const options=currentChatOptions(),payload=await runChat({message:`${mode.toUpperCase()} REQUEST\n\nNote: ${item.title}\nNote content:\n${item.content}\n\nRequest: ${question}`,system:"Use only the supplied note for claims about it. Clearly identify unsupported or missing information.",...options}),result=extractText(payload);$("#labs-knowledge-result").textContent=result;await saveCollection("knowledgeSessions",[{id:uid(),noteId:item.id,noteTitle:item.title,mode,question,result:result.slice(0,4000),createdAt:now()},...collection("knowledgeSessions")].slice(0,50),"#labs-knowledge-status");show("#labs-knowledge-status","AI request completed and the session was saved to your account.","success");}catch(error){show("#labs-knowledge-status",error.message,"error");}
 };
 $("#labs-knowledge-ask")?.addEventListener("click",()=>askKnowledge("answer"));$("#labs-knowledge-summary")?.addEventListener("click",()=>askKnowledge("summary"));$("#labs-knowledge-extract")?.addEventListener("click",()=>askKnowledge("extraction"));

 function workflowConfig(){return {trigger:$("#labs-workflow-trigger").value,input:$("#labs-workflow-input").value,agent:$("#labs-workflow-agent").value,condition:$("#labs-workflow-condition").value,keyword:$("#labs-workflow-keyword").value,action:$("#labs-workflow-action").value,output:$("#labs-workflow-output").value};}
 $("#labs-save-workflow")?.addEventListener("click",async()=>{if(!$("#labs-workflow-name").value.trim())return show("#labs-workflow-status","Name the workflow before saving.","error");try{const existing=collection("workflows").find(workflow=>String(workflow.id)===String(state.selectedWorkflow)),workflow={id:existing?.id||uid(),name:$("#labs-workflow-name").value.trim(),config:workflowConfig(),createdAt:existing?.createdAt||now()};await saveCollection("workflows",[workflow,...collection("workflows").filter(item=>String(item.id)!==String(workflow.id))].slice(0,50),"#labs-workflow-status");state.selectedWorkflow=workflow.id;populateWorkflowAgents();}catch(error){show("#labs-workflow-status",error.message,"error");}});
 $("#labs-run-workflow")?.addEventListener("click",async()=>{
  const name=$("#labs-workflow-name").value.trim(),config=workflowConfig(),input=config.input.trim();if(!name)return show("#labs-workflow-status","Give the workflow a name.","error");if(!input)return show("#labs-workflow-status","Provide workflow input before testing.","error");if(config.condition==="contains"&&!config.keyword.trim())return show("#labs-workflow-status","Enter a condition keyword.","error");
  let output,status="success";
  try{
   if(!evaluateWorkflowCondition(config.condition,input,config.keyword))throw new Error("Condition was not met; downstream actions were not run.");
   if(config.action==="output")output=input;
   else if(config.action==="knowledge"){const item=selectedKnowledge();if(!item)throw new Error("Create a Knowledge Vault note and select it in Knowledge Lab first.");output=item.content;}
   else{
    if(!$("#labs-workflow-permission").checked)throw new Error("Consent is required before external AI or research requests.");
    if(config.action==="research"){await waitForApi();const result=await request("/api/research/search",{method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":uid()},body:JSON.stringify({query:input,count:6})});output=JSON.stringify(result.results||result,null,2);}
    else{const agent=collection("agents").find(item=>String(item.id)===String(config.agent)),system=agent?`Workflow agent: ${agent.name}\nPersonality: ${agent.personality}\nInstructions: ${agent.instructions}`:undefined;const payload=await runChat({message:`Workflow input:\n${input}\n\nReturn a concise result.`,system,...currentChatOptions()});output=extractText(payload);}
   }
  }catch(error){output=error.message;status="error";}
  const run={id:uid(),workflowId:state.selectedWorkflow||null,workflowName:name,status,output:String(output).slice(0,4000),createdAt:now()};$("#labs-workflow-result").textContent=config.output==="json"?JSON.stringify({status,...run},null,2):String(output);
  try{await saveCollection("workflowRuns",[run,...collection("workflowRuns")].slice(0,30),"#labs-workflow-status");show("#labs-workflow-status",status==="success"?"Workflow test completed and recorded.":"Workflow error recorded; downstream actions stopped.",status==="success"?"success":"error");}catch(error){show("#labs-workflow-status",error.message,"error");}
 });

 document.addEventListener("aether:labs-open-workflow",event=>{state.selectedWorkflow=event.detail?.id||null;setTab("workflow");loadWorkflow();});
 document.addEventListener("aether:account-preferences-updated",event=>{if(event.detail?.state)state.state={...state.state,preferences:event.detail.state.preferences||state.state.preferences};});
 document.addEventListener("aether:personalization-applied",event=>{const prefs=event.detail?.preferences;if(!prefs)return;const provider=$("#labs-provider"),model=$("#labs-model");if(provider&&document.activeElement!==provider&&prefs.defaultProvider&&[...provider.options].some(option=>option.value===prefs.defaultProvider&&!option.disabled)){provider.value=prefs.defaultProvider;loadCatalog(provider.value);}if(model&&document.activeElement!==model&&prefs.defaultModel&&[...model.options].some(option=>option.value===prefs.defaultModel))model.value=prefs.defaultModel;});
}

async function init(){
 bindEvents();window.addEventListener("aether:workspace-ready",loadAccount);window.addEventListener("aether:workspace-hidden",resetAccount);
 window.addEventListener("aether:section-activated",event=>{state.active=event.detail?.sectionId==="labs-section";if(state.active)loadLabsDetails().catch(error=>show("#labs-global-status",error.message,"error"));});
 if(hasApi()&&document.body.classList.contains("workspace-active"))await loadAccount();
}
init().catch(error=>show("#labs-global-status",error.message,"error"));
