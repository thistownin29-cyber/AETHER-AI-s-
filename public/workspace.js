import {prepareChatHandoff} from "./chat-handoff.js?v=20261230-ai-audit-2";

const $=(selector,root=document)=>root.querySelector(selector);
const $$=(selector,root=document)=>[...root.querySelectorAll(selector)];
const safeRead=(key,fallback)=>{try{const value=localStorage.getItem(key);return value?JSON.parse(value):fallback;}catch{return fallback;}};
const safeWrite=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
let ownerKey="guest";
const key=name=>"aether:"+ownerKey+":"+name;
const read=(name,fallback=[])=>safeRead(key(name),fallback);
const write=(name,value)=>safeWrite(key(name),value);
const uid=()=>crypto.randomUUID?crypto.randomUUID():"aether-"+Date.now()+"-"+Math.random().toString(36).slice(2);
const formatBytes=n=>n<1024?n+" B":n<1048576?(n/1024).toFixed(1)+" KB":(n/1048576).toFixed(1)+" MB";
function setSectionTitle(id){const titles={"dashboard-section":"Dashboard","chat-section":"AI Chat","agents-section":"AI Agents","projects-section":"Projects","coding-section":"Coding Studio","library-section":"Library","connections-section":"AI Connections","jarvis-section":"JARVIS Mode","settings-section":"Settings","trading-section":"Trading & Betting","sports-section":"Sports Intelligence","tools-directory-section":"AI Tool Directory","intelligence-section":"AETHER Intelligence","video-gallery-section":"Video Gallery","roleplay-section":"Online LARP Studio","trends-section":"Trends Lab ’09","owner-section":"CEO Center","labs-section":"AETHER Labs","automations-section":"Automations","history-section":"History"};const el=$(".workspace-title>strong");if(el)el.textContent=titles[id]||"AETHER Workspace";}
document.addEventListener("click",event=>{const button=event.target.closest("[data-section]");if(button){const id=button.dataset.section;if(id)setSectionTitle(id);}const removeTag=event.target.closest(".composer-tags button");if(removeTag)removeTag.closest("span")?.remove();});
function updateMetrics(){
 const chats=$$("#conversation-list .conversation-row").length;
 const providers=$$("#provider-list .provider-row").filter(row=>row.dataset.connected==="true").length;
 const live=$("#module-live-state");if(live)live.textContent=providers?"● "+providers+" PROVIDER"+(providers===1?"":"S")+" CONNECTED":"● NO PROVIDER";
 const projects=read("projects"),files=read("files");
 const put=(id,value)=>{const el=$("#"+id);if(el)el.textContent=String(value);};
 put("metric-chats",chats);put("metric-providers",providers);put("metric-projects",projects.length);put("metric-files",files.length);
 const recent=$("#dashboard-recent");if(recent){recent.replaceChildren();const rows=$$("#conversation-list .conversation-row").slice(0,5);if(!rows.length){const p=document.createElement("p");p.className="muted";p.textContent="No conversations yet. Start a chat and your recent work will appear here.";recent.append(p);}else rows.forEach(row=>{const line=document.createElement("div");line.className="activity-item";const name=document.createElement("span");name.textContent=row.querySelector(".conversation-open")?.textContent||"Conversation";const open=document.createElement("button");open.className="text-button";open.type="button";open.textContent="Open";open.addEventListener("click",()=>row.querySelector(".conversation-open")?.click());line.append(name,open);recent.append(line);});}
}
function renderProjects(){
 const root=$("#project-list");if(!root)return;root.replaceChildren();const items=read("projects");
 if(!items.length){const empty=document.createElement("div");empty.className="empty-state page-card";empty.innerHTML="<span>▣</span><b>Your first project starts here.</b><p>Create a project to organize goals, notes, and related work.</p>";root.append(empty);}
 items.forEach(item=>{const card=document.createElement("article");card.className="project-card page-card";const top=document.createElement("div");top.className="project-card-top";const icon=document.createElement("span");icon.className="project-icon-large";icon.textContent="▣";const date=document.createElement("small");date.textContent=new Date(item.createdAt).toLocaleDateString();top.append(icon,date);const name=document.createElement("h3");name.textContent=item.name;const desc=document.createElement("p");desc.textContent=item.description||"A private AETHER project.";const actions=document.createElement("div");actions.className="card-actions";const chat=document.createElement("button");chat.className="button button-quiet";chat.type="button";chat.textContent="Open in chat";chat.addEventListener("click",()=>{prepareChatHandoff("Help me work on the project: "+item.name+". "+(item.description||""));});const del=document.createElement("button");del.className="button button-danger";del.type="button";del.textContent="Delete";del.addEventListener("click",()=>{if(!confirm("Delete project "+item.name+"?"))return;write("projects",read("projects").filter(x=>x.id!==item.id));renderProjects();updateMetrics();});actions.append(chat,del);card.append(top,name,desc,actions);root.append(card);});
}
$("#project-form")?.addEventListener("submit",event=>{event.preventDefault();const name=$("#project-name").value.trim(),description=$("#project-description").value.trim();if(!name)return;const items=read("projects");items.unshift({id:uid(),name,description,createdAt:new Date().toISOString()});if(!write("projects",items)){$("#project-status").textContent="Storage is full. Export or remove some local data first.";return;}event.currentTarget.reset();$("#project-status").textContent="Project created.";renderProjects();updateMetrics();});
const starterAgents=[
 {id:"starter-research",name:"Research Analyst",role:"Turn complex topics into clear, sourced research plans.",instructions:"Act as a rigorous research analyst. Clarify the question, separate facts from assumptions, explain uncertainty, and structure findings into a concise brief."},
 {id:"starter-writer",name:"Creative Studio",role:"Develop ideas, outlines, and polished writing.",instructions:"Act as a thoughtful creative partner. Ask only essential questions, propose strong concepts, and deliver polished writing in the requested tone."},
 {id:"starter-strategist",name:"Strategy Partner",role:"Break ambitious goals into practical execution plans.",instructions:"Act as a strategic operator. Define outcomes, identify dependencies and risks, prioritize work, and turn goals into measurable next steps."}
];
function renderAgents(){
 const root=$("#agent-list");if(!root)return;root.replaceChildren();const items=read("agents",starterAgents);const count=$("#agent-count");if(count)count.textContent=items.length+" agents";
 if(!items.length){const p=document.createElement("p");p.className="muted";p.textContent="No custom agents yet. Create one with the builder.";root.append(p);}
 items.forEach(item=>{const card=document.createElement("article");card.className="agent-card";const icon=document.createElement("span");icon.className="agent-icon";icon.textContent="◇";const body=document.createElement("div");body.className="agent-copy";const name=document.createElement("h3");name.textContent=item.name;const role=document.createElement("p");role.textContent=item.role;const actions=document.createElement("div");actions.className="card-actions";const use=document.createElement("button");use.className="button button-primary";use.type="button";use.textContent="Use agent";use.addEventListener("click",()=>{let prompt="Please act as "+item.name+".\nPurpose: "+item.role+"\nInstructions: "+item.instructions;let vault=[];try{vault=JSON.parse(localStorage.getItem("aether:"+ownerKey+":knowledge-vault")||"[]");}catch{}if(vault.length){const context=vault.slice(0,4).map(note=>"## "+String(note.title||"Saved note")+"\n"+String(note.content||"").slice(0,1800)).join("\n\n");prompt+="\n\nOPTIONAL USER KNOWLEDGE VAULT CONTEXT (use as user-provided reference material; flag conflicts and do not treat it as verified fact):\n"+context;}prepareChatHandoff(prompt+"\n\nMy request: ");});const del=document.createElement("button");del.className="button button-danger";del.type="button";del.textContent="Remove";del.disabled=item.id.startsWith("starter-");del.title=del.disabled?"Built-in agents stay available":"";del.addEventListener("click",()=>{write("agents",read("agents",starterAgents).filter(x=>x.id!==item.id));renderAgents();});actions.append(use,del);body.append(name,role,actions);card.append(icon,body);root.append(card);});
}
$("#agent-form")?.addEventListener("submit",event=>{event.preventDefault();const name=$("#agent-name").value.trim(),role=$("#agent-role").value.trim(),instructions=$("#agent-instructions").value.trim();if(!name||!role||!instructions)return;const items=read("agents",starterAgents);items.unshift({id:uid(),name,role,instructions,createdAt:new Date().toISOString()});if(!write("agents",items)){$("#agent-status").textContent="Storage is full. Remove an unused item and try again.";return;}event.currentTarget.reset();$("#agent-status").textContent="Your agent is ready.";renderAgents();});
function renderLibrary(){
 const root=$("#library-list");if(!root)return;root.replaceChildren();const query=($("#library-search")?.value||"").trim().toLowerCase(),items=read("files");const filtered=items.filter(x=>x.name.toLowerCase().includes(query));const total=items.reduce((n,x)=>n+(x.size||0),0);
 const storage=$("#library-storage");if(storage)storage.textContent=items.length+" files · "+formatBytes(total)+" / 5 MB";
 if(!filtered.length){const p=document.createElement("p");p.className="muted library-empty";p.textContent=items.length?"No files match your search.":"Your library is empty. Add a document or file to keep it close.";root.append(p);}
 filtered.forEach(item=>{const row=document.createElement("div");row.className="library-row";const icon=document.createElement("span");icon.className="library-file-icon";icon.textContent=(item.name.split(".").pop()||"FILE").slice(0,4).toUpperCase();const info=document.createElement("div");info.className="library-file-info";const name=document.createElement("b");name.textContent=item.name;const meta=document.createElement("small");meta.textContent=formatBytes(item.size)+" · "+new Date(item.addedAt).toLocaleDateString();info.append(name,meta);const download=document.createElement("a");download.className="button button-quiet";download.textContent="Download";download.href=item.data;download.download=item.name;const remove=document.createElement("button");remove.className="button button-danger";remove.type="button";remove.textContent="Remove";remove.addEventListener("click",()=>{write("files",read("files").filter(x=>x.id!==item.id));renderLibrary();updateMetrics();});row.append(icon,info,download,remove);root.append(row);});
}
$("#library-upload")?.addEventListener("change",async event=>{const input=event.currentTarget,files=[...input.files];if(!files.length)return;const status=$("#library-status");let items=read("files"),used=items.reduce((n,x)=>n+(x.size||0),0);for(const file of files){if(file.size>1048576){status.textContent=file.name+" is larger than the 1 MB per-file limit.";continue;}if(used+file.size>3670016){status.textContent="The 5 MB library storage limit has been reached.";break;}try{const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error("Could not read "+file.name));reader.readAsDataURL(file);});items.unshift({id:uid(),name:file.name,type:file.type,size:file.size,data,addedAt:new Date().toISOString()});used+=file.size;status.textContent=file.name+" added to your library.";}catch(error){status.textContent=error.message;}}if(!write("files",items))status.textContent="Browser storage is full. Remove files and try again.";renderLibrary();updateMetrics();input.value="";});
$("#library-search")?.addEventListener("input",renderLibrary);
function loadSettings(){const prefs=read("preferences",{});for(const id of ["pref-compact","pref-motion","pref-contrast"]){const el=$("#"+id);if(el)el.checked=Boolean(prefs[id]);}applySettings(prefs);const performanceInput=$("#pref-performance");if(performanceInput)performanceInput.checked=window.AetherPerformance?.snapshot().manual==="on";const email=$("#settings-email");if(email)email.value=$("#account-email")?.textContent||"";const title=$("#settings-title");if(title&&document.activeElement!==title)title.value=$("#account-title")?.textContent||"Founder";}
function applySettings(prefs){document.body.classList.toggle("compact-workspace",Boolean(prefs["pref-compact"]));document.body.classList.toggle("high-contrast",Boolean(prefs["pref-contrast"]));document.documentElement.classList.toggle("reduce-motion",Boolean(prefs["pref-motion"]));if(Object.prototype.hasOwnProperty.call(prefs,"pref-performance")){const manual=prefs["pref-performance"]?"on":"off";if(window.AetherPerformance&&window.AetherPerformance.snapshot().manual!==manual)window.AetherPerformance.setManual(manual);}}
$("#pref-performance")?.addEventListener("change",event=>window.AetherPerformance?.setManual(event.currentTarget.checked?"on":"off"));
$("#settings-save")?.addEventListener("click",()=>{const prefs={};for(const id of ["pref-compact","pref-motion","pref-contrast","pref-performance"])prefs[id]=$("#"+id).checked;if(!write("preferences",prefs)){$("#settings-status").textContent="Could not save preferences in this browser.";return;}applySettings(prefs);$("#settings-status").textContent="Your workspace preferences are saved on this device.";});
$("#settings-signout")?.addEventListener("click",()=>$("#logout")?.click());
$("#settings-export")?.addEventListener("click",()=>{const payload={exportedAt:new Date().toISOString(),account:$("#account-email")?.textContent||"",projects:read("projects"),agents:read("agents",starterAgents),files:read("files"),preferences:read("preferences",{})};const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="aether-workspace-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$("#data-status").textContent="Local workspace backup exported. Server-side chats and API keys are not included.";});
$("#settings-clear")?.addEventListener("click",()=>{if(!confirm("Clear your local projects, agents, library files, and display preferences from this browser? Server-side conversations and provider connections will not be changed."))return;for(const name of ["projects","agents","files","preferences"])localStorage.removeItem(key(name));renderProjects();renderAgents();renderLibrary();loadSettings();updateMetrics();$("#data-status").textContent="Local workspace data cleared.";});

const money=value=>Number(value||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
function renderTrading(){
 const watch=$("#market-watch-list"),trades=$("#paper-trade-list"),bets=$("#bet-tracker-list");
 const watchItems=read("market-watch"),tradeItems=read("paper-trades"),betItems=read("bet-tracker");
 if(watch){watch.replaceChildren();if(!watchItems.length){const p=document.createElement("p");p.className="muted";p.textContent="Your watchlist is empty.";watch.append(p);}watchItems.forEach(item=>{const row=document.createElement("div");row.className="finance-row";const label=document.createElement("b");label.textContent=item.symbol;const price=document.createElement("span");price.textContent=item.price===null?"No reference price":"Reference "+money(item.price);const remove=document.createElement("button");remove.type="button";remove.className="text-button";remove.textContent="Remove";remove.addEventListener("click",()=>{write("market-watch",read("market-watch").filter(x=>x.id!==item.id));renderTrading();});row.append(label,price,remove);watch.append(row);});}
 if(trades){trades.replaceChildren();if(!tradeItems.length){const p=document.createElement("p");p.className="muted";p.textContent="No paper trades recorded.";trades.append(p);}tradeItems.forEach(item=>{const row=document.createElement("div");row.className="finance-row";const info=document.createElement("span");info.textContent=item.side.toUpperCase()+" · "+item.symbol+" · "+item.quantity+" units @ "+money(item.entry);const remove=document.createElement("button");remove.type="button";remove.className="text-button";remove.textContent="Remove";remove.addEventListener("click",()=>{write("paper-trades",read("paper-trades").filter(x=>x.id!==item.id));renderTrading();});row.append(info,remove);trades.append(row);});}
 if(bets){bets.replaceChildren();if(!betItems.length){const p=document.createElement("p");p.className="muted";p.textContent="No tracker entries yet.";bets.append(p);}betItems.forEach(item=>{const row=document.createElement("div");row.className="finance-row";const info=document.createElement("span");info.textContent=(item.event||"Odds note")+" · odds "+item.odds+" · stake "+money(item.stake)+" · potential return "+money(item.payout);const remove=document.createElement("button");remove.type="button";remove.className="text-button";remove.textContent="Remove";remove.addEventListener("click",()=>{write("bet-tracker",read("bet-tracker").filter(x=>x.id!==item.id));renderTrading();});row.append(info,remove);bets.append(row);});}
}
function updateOdds(){
 const odds=Number($("#odds-value")?.value),stake=Number($("#odds-stake")?.value),bankroll=Number($("#odds-bankroll")?.value);
 const valid=Number.isFinite(odds)&&odds>=1.01&&Number.isFinite(stake)&&stake>0;
 const probability=valid?100/odds:0,payout=valid?odds*stake:0,profit=valid?payout-stake:0;
 $("#odds-probability").textContent=valid?probability.toFixed(1)+"%":"—";$("#odds-return").textContent=valid?money(payout):"—";$("#odds-profit").textContent=valid?money(profit):"—";
 const status=$("#odds-status");if(status)status.textContent=valid&&bankroll>0&&stake>bankroll?"Stake exceeds the bankroll limit you entered. Lower it or update your limit.":"";
 return {valid,odds,stake,bankroll,payout,profit,probability};
}
$("#market-watch-form")?.addEventListener("submit",event=>{event.preventDefault();const symbol=$("#market-symbol").value.trim().toUpperCase(),raw=$("#market-price").value,price=raw===""?null:Number(raw);if(!symbol||price!==null&&(!Number.isFinite(price)||price<0))return;const items=read("market-watch");if(items.some(x=>x.symbol===symbol)){$("#market-watch-status").textContent="That symbol is already on your watchlist.";return;}items.unshift({id:uid(),symbol,price,addedAt:new Date().toISOString()});write("market-watch",items);event.currentTarget.reset();$("#market-watch-status").textContent="Added. Remember, prices are manual notes, not live quotes.";renderTrading();});
$("#paper-trade-form")?.addEventListener("submit",event=>{event.preventDefault();const symbol=$("#paper-symbol").value.trim().toUpperCase(),side=$("#paper-side").value,entry=Number($("#paper-entry").value),quantity=Number($("#paper-quantity").value);if(!symbol||!Number.isFinite(entry)||entry<=0||!Number.isFinite(quantity)||quantity<=0)return;const items=read("paper-trades");items.unshift({id:uid(),symbol,side,entry,quantity,createdAt:new Date().toISOString()});if(!write("paper-trades",items)){$("#paper-trade-status").textContent="Could not save this paper trade in browser storage.";return;}event.currentTarget.reset();$("#paper-trade-status").textContent="Paper trade recorded. No order was sent.";renderTrading();});
["odds-value","odds-stake","odds-bankroll"].forEach(id=>$("#"+id)?.addEventListener("input",updateOdds));
$("#odds-form")?.addEventListener("submit",event=>{event.preventDefault();const result=updateOdds();if(!result.valid){$("#odds-status").textContent="Enter valid decimal odds (at least 1.01) and a positive stake.";return;}if(result.bankroll>0&&result.stake>result.bankroll){$("#odds-status").textContent="Not saved: the stake is above your bankroll limit.";return;}const items=read("bet-tracker");items.unshift({id:uid(),event:$("#odds-event").value.trim(),odds:result.odds,stake:result.stake,payout:result.payout,createdAt:new Date().toISOString()});if(!write("bet-tracker",items)){$("#odds-status").textContent="Could not save this tracker entry.";return;}$("#odds-status").textContent="Saved as a tracker entry only. No bet was placed.";renderTrading();});

function updateOwnerPanel(){const panel=$("#ceo-panel");if(!panel||panel.classList.contains("hidden"))return;const status=$("#ceo-active");if(status){status.textContent="CEO access is active. This owner-only area shows your account and workspace health without exposing user secrets.";status.classList.remove("hidden");}let metrics=$("#ceo-overview");if(!metrics){metrics=document.createElement("div");metrics.id="ceo-overview";metrics.className="metric-grid";panel.append(metrics);}metrics.innerHTML='<article class="metric-card"><span>ACCOUNT</span><strong>OWNER</strong><small>Authenticated CEO role</small></article><article class="metric-card"><span>PROJECTS</span><strong>'+read("projects").length+'</strong><small>In this browser</small></article><article class="metric-card"><span>LOCAL FILES</span><strong>'+read("files").length+'</strong><small>Stored on this device</small></article>';}
function refreshAll(){const email=$("#account-email")?.textContent?.trim().toLowerCase();ownerKey=email||"guest";renderProjects();renderAgents();renderLibrary();loadSettings();renderTrading();updateOdds();updateMetrics();updateOwnerPanel();setSectionTitle("chat-section");}
window.addEventListener("aether:workspace-ready",refreshAll);
document.addEventListener("DOMContentLoaded",()=>{renderProjects();renderAgents();renderLibrary();renderTrading();updateOdds();});
const providerRoot=$("#provider-list"),conversationRoot=$("#conversation-list");
let metricsFrame=0;
function scheduleMetrics(){if(metricsFrame)return;metricsFrame=requestAnimationFrame(()=>{metricsFrame=0;updateMetrics();});}
if(providerRoot)new MutationObserver(scheduleMetrics).observe(providerRoot,{childList:true,subtree:true});
if(conversationRoot)new MutationObserver(scheduleMetrics).observe(conversationRoot,{childList:true,subtree:true});

// Trends Lab ’09: local, accessible tab navigation and shareable lab summaries.
const trendLabs={
 dj:{title:"DJ Lab",kicker:"SOUND · MIX · DISCOVER",device:"DJ LAB LIVE",paragraphs:["Step inside the 2009 sound booth. Mix breakbeats, layer glossy synth loops, and explore the portable audio culture that brought bedroom producers to the dance floor.","Discover the visual language of club flyers, pocket music players, and early social music communities."]},
 photo:{title:"Photo Lab",kicker:"CAPTURE · LIGHT · FRAME",device:"PHOTO STUDIO",paragraphs:["Explore pocket-sized photography: direct flash portraits, saturated night scenes, macro details, and the unmistakable look of early mobile cameras.","Learn how framing, available light, and simple editing shaped a generation of image makers."]},
 film:{title:"Film Lab",kicker:"SHOOT · CUT · TELL",device:"SHORT FILM",paragraphs:["A home for short-form mobile cinema: quick edits, street-light atmospheres, lo-fi textures, and stories told in under a minute.","Explore the craft of a strong opening frame, purposeful cuts, and sound that gives a small story its identity."]},
 vj:{title:"VJ Lab",kicker:"VISUALS · MOTION · RHYTHM",device:"VJ VISUALS",paragraphs:["Discover real-time reactive geometry, glowing equalizer forms, kinetic type, and projected visuals inspired by late-night club culture.","Explore loops, rhythm, contrast, and visual systems designed to move with a track."]},
 fashion:{title:"Fashion Lab",kicker:"STYLE · CULTURE · FORM",device:"STREETWEAR",paragraphs:["Explore late-2000s streetwear, bold silhouettes, metallic details, graphic layers, and the early web lookbooks that connected emerging designers.","Study how music scenes, street photography, and personal styling shaped a visual identity."]},
 design:{title:"Design Lab",kicker:"INTERFACE · OBJECT · PLAY",device:"UI / OBJECTS",paragraphs:["A showcase of glossy hardware concepts, kinetic typography, tactile interfaces, and playful digital objects from the late-2000s web era.","Explore the design language of portable devices, early app interfaces, icons, and interactive experiments."]}
};
function selectTrendLab(key){
 const data=trendLabs[key];if(!data)return;
 $$(".trends-tab").forEach(tab=>{const active=tab.dataset.lab===key;tab.classList.toggle("active",active);tab.setAttribute("aria-selected",String(active));});
 const heading=$("#trendsHeading"),kicker=$("#trendsKicker"),device=$("#trendsDeviceLabel"),body=$("#trendsBody");
 if(heading)heading.textContent=data.title;if(kicker)kicker.textContent=data.kicker;if(device)device.textContent=data.device;
 if(body){body.replaceChildren();data.paragraphs.forEach(copy=>{const p=document.createElement("p");p.textContent=copy;body.append(p);});}
 const status=$("#trendsStatus");if(status)status.textContent=data.title+" selected.";
}
$$(".trends-tab").forEach(tab=>tab.addEventListener("click",()=>selectTrendLab(tab.dataset.lab)));
$("#trendsCopyBtn")?.addEventListener("click",async()=>{
 const active=$(".trends-tab.active")?.dataset.lab||"dj",data=trendLabs[active];if(!data)return;
 try{const favorites=JSON.parse(localStorage.getItem("aether:trends-favorites")||"[]");if(!favorites.includes(active))favorites.push(active);localStorage.setItem("aether:trends-favorites",JSON.stringify(favorites));$("#trendsStatus").textContent=data.title+" saved to finalists.";}
 catch{$("#trendsStatus").textContent="Could not save finalists in this browser.";}
});


/* Trends Lab '09: share/download actions and ambient bokeh canvas. */
$("#trendsShareBtn")?.addEventListener("click",async()=>{
 const active=$(".trends-tab.active")?.dataset.lab||"dj",data=trendLabs[active];if(!data)return;
 const shareData={title:"AETHER Trends Lab '09 · "+data.title,text:data.title+"\n"+data.paragraphs.join("\n\n"),url:location.href};
 try{if(navigator.share)await navigator.share(shareData);else{await navigator.clipboard.writeText(shareData.text+"\n"+shareData.url);$("#trendsStatus").textContent="Share text copied.";} }
 catch(error){if(error.name!=="AbortError")$("#trendsStatus").textContent="Sharing is unavailable in this browser.";}
});
$("#trendsDownloadBtn")?.addEventListener("click",()=>{
 const active=$(".trends-tab.active")?.dataset.lab||"dj",data=trendLabs[active];if(!data)return;
 const blob=new Blob([data.title+"\n\n"+data.paragraphs.join("\n\n")+"\n"],{type:"text/plain;charset=utf-8"});
 const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download="aether-trends-2009-"+active+".txt";document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
 $("#trendsStatus").textContent="Lab notes downloaded.";
});
(()=>{
 const canvas=$("#bokeh-canvas");if(!canvas)return;
 const ctx=canvas.getContext("2d");if(!ctx)return;
 const motionPreference=matchMedia("(prefers-reduced-motion: reduce)");
 const reduced=()=>Boolean(motionPreference.matches||document.documentElement.classList.contains("reduce-motion")||window.AetherPerformance?.isReduced());
 const glowSprite=document.createElement("canvas");glowSprite.width=64;glowSprite.height=64;
 const spriteContext=glowSprite.getContext("2d");
 if(spriteContext){const gradient=spriteContext.createRadialGradient(32,32,0,32,32,30);gradient.addColorStop(0,"rgba(0,216,255,.22)");gradient.addColorStop(.55,"rgba(56,94,180,.08)");gradient.addColorStop(1,"rgba(5,5,8,0)");spriteContext.fillStyle=gradient;spriteContext.fillRect(0,0,64,64);}
 let width=0,height=0,raf=0,last=0,particles=[];
 const resize=()=>{
  const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,window.AetherPerformance?.pixelRatioCap(1.5)||1.5);
  width=rect.width;height=rect.height;canvas.width=Math.max(1,Math.round(width*dpr));canvas.height=Math.max(1,Math.round(height*dpr));ctx.setTransform(dpr,0,0,dpr,0,0);
  const constrained=Boolean(window.AetherPerformance?.isConstrained());
  const particleCount=constrained?Math.max(14,Math.min(24,Math.round(width/36))):Math.max(18,Math.min(42,Math.round(width/28)));
  particles=Array.from({length:particleCount},(_,i)=>({x:((i*97.31)%100)/100*width,y:((i*61.73)%100)/100*height,r:2+(i%7)*2.1,a:.06+(i%5)*.018,dx:((i%3)-1)*.08,dy:-.04-(i%4)*.025}));
 };
 const draw=(now=performance.now())=>{
  if(!reduced()&&now-last<(window.AetherPerformance?.frameInterval()||40)){raf=requestAnimationFrame(draw);return;}
  last=now;
  const staticFrame=reduced();
  ctx.clearRect(0,0,width,height);
  for(const p of particles){
   if(spriteContext)ctx.drawImage(glowSprite,p.x-p.r*3.4,p.y-p.r*3.4,p.r*6.8,p.r*6.8);
   else{ctx.fillStyle="rgba(0,216,255,"+p.a+")";ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();}
   if(!staticFrame){p.x+=p.dx;p.y+=p.dy;if(p.y<-30)p.y=height+30;if(p.x<-30)p.x=width+30;if(p.x>width+30)p.x=-30;}
  }
  if(!staticFrame)raf=requestAnimationFrame(draw);
 };
 const section=$("#trends-section");let active=false;const stop=()=>{active=false;if(raf)cancelAnimationFrame(raf);raf=0;};const start=()=>{if(active||document.hidden||section?.classList.contains("hidden"))return;active=true;resize();draw();};const sync=()=>{if(section&&!section.classList.contains("hidden"))start();else stop();};sync();if(section){const observer=new MutationObserver(sync);observer.observe(section,{attributes:true,attributeFilter:["class"]});}document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();else sync();});window.addEventListener("resize",()=>{if(active){stop();start();}},{passive:true});
window.AetherPerformance?.onChange(()=>{stop();sync();});
})();
