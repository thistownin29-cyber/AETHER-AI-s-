const root=document.querySelector("#roleplay-section");
if(root){
 const tabs=[...root.querySelectorAll("[data-larp-tab]")];
 const panels=[...root.querySelectorAll("[data-larp-panel]")];
 function activateTab(id,{focus=false}={}){
  panels.forEach(panel=>{panel.hidden=panel.dataset.larpPanel!==id;});
  tabs.forEach((button,index)=>{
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
 const cards=[...root.querySelectorAll(".larp-card")];
 const filters=[...root.querySelectorAll("[data-larp-filter]")];
 const count=root.querySelector("#larp-count");
 function applyFilter(filter){
  let visible=0;
  cards.forEach(card=>{const show=filter==="all"||card.dataset.larpCategory===filter;card.hidden=!show;if(show)visible++;});
  filters.forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.larpFilter===filter)));
  if(count)count.textContent=visible+" concept"+(visible===1?"":"s");
 }
 filters.forEach(button=>button.addEventListener("click",()=>applyFilter(button.dataset.larpFilter)));
 const hubCards=[...root.querySelectorAll("[data-hub-category]")];
 const hubFilters=[...root.querySelectorAll("[data-hub-filter]")];
 const hubSearch=root.querySelector("#larp-hub-search"),hubCount=root.querySelector("#larp-hub-count"),hubEmpty=root.querySelector("#larp-hub-empty");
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
 const form=root.querySelector("#larp-prompt-form"),output=root.querySelector("#larp-prompt-output"),copy=root.querySelector("#larp-copy-prompt"),status=root.querySelector("#larp-prompt-status");
 let currentPrompt="";
 form?.addEventListener("submit",event=>{
  event.preventDefault();
  const persona=root.querySelector("#larp-persona")?.value||"creator";
  const format=root.querySelector("#larp-format")?.value||"short video";
  const scenario=(root.querySelector("#larp-scenario")?.value||"").trim().slice(0,120)||"a fictional creative journey";
  if(/impersonat|without permission|real person|guaranteed (wealth|income)|scam/i.test(scenario)){
   currentPrompt="";if(output)output.textContent="Choose a fictional, consensual scenario instead.";if(copy)copy.disabled=true;if(status)status.textContent="Keep the scenario fictional and do not impersonate someone without permission.";return;
  }
  currentPrompt=`Create a short, fictional ${format} featuring a ${persona} persona in ${scenario}. Use original visuals and label the result "AI-generated / parody." Use only consensual likenesses, and do not present staged wealth, identity, or financial results as real.`;
  if(output)output.textContent=currentPrompt;
  if(copy)copy.disabled=false;
  if(status)status.textContent="Prompt built locally. No model request was made.";
 });
 copy?.addEventListener("click",async()=>{
  if(!currentPrompt||!output)return;
  try{
   if(!navigator.clipboard?.writeText)throw new Error("Clipboard unavailable");
   await navigator.clipboard.writeText(currentPrompt);
   if(status)status.textContent="Prompt copied to your clipboard.";
  }catch{
   const selection=window.getSelection(),range=document.createRange();range.selectNodeContents(output);selection?.removeAllRanges();selection?.addRange(range);
   if(status)status.textContent="Prompt selected. Press Ctrl/Cmd+C to copy.";
  }
 });
 applyFilter("all");
 applyHubFilter();
 activateTab("ai");
}
