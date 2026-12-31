import {prepareChatHandoff} from "./chat-handoff.js?v=20261230-ai-audit-2";

const $=s=>document.querySelector(s);
const email=()=>($("#account-email")?.textContent||"guest").trim().toLowerCase()||"guest";
const storeKey=name=>"aether:"+email()+":"+name;
const read=(name)=>{try{const value=JSON.parse(localStorage.getItem(storeKey(name))||"[]");return Array.isArray(value)?value:[];}catch{return[];}};
const write=(name,value)=>{try{localStorage.setItem(storeKey(name),JSON.stringify(value));return true;}catch{return false;}};
const id=()=>crypto.randomUUID?.()||String(Date.now())+Math.random();
const status=(selector,message,error=false)=>{const el=$(selector);if(el){el.textContent=message;el.classList.toggle("error",error);}};
function safePublicUrl(value){try{const u=new URL(value);if(!["http:","https:"].includes(u.protocol)||u.username||u.password)return null;const host=u.hostname.toLowerCase();if(host==="localhost"||host==="127.0.0.1"||host==="::1"||host.endsWith(".local")||/^10\./.test(host)||/^192\.168\./.test(host)||/^172\.(1[6-9]|2[0-9]|3[01])\./.test(host))return null;return u.href;}catch{return null;}}
async function syncVault(){const api=window.aetherApi;if(!api)return;try{const data=await api("/api/knowledge");const notes=(data.notes||[]).map(n=>({id:n.id,title:n.title,content:n.content,createdAt:n.created_at||n.createdAt,updatedAt:n.updated_at||n.updatedAt}));if(!write("knowledge-vault",notes))status("#vault-status","Cloud vault loaded, but the local agent cache could not be updated.",true);else status("#vault-status","Cloud vault synced. Your notes are saved to your account.");renderVault();renderVaultGraph();}catch(error){status("#vault-status","Could not sync your cloud vault: "+error.message+". Local notes remain available on this device.",true);}}
function vaultWikiRefs(note){return [...new Set([...String(note.content||"").matchAll(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g)].map(m=>m[1].trim()).filter(Boolean))];}
async function createVaultNoteFromLink(title){const clean=String(title||"").trim().slice(0,100);if(!clean)return;const existing=read("knowledge-vault").find(n=>String(n.title||"").trim().toLowerCase()===clean.toLowerCase());if(existing){focusVaultNote(existing.title);return;}try{let note;if(window.aetherApi){const result=await window.aetherApi("/api/knowledge",{method:"POST",body:JSON.stringify({title:clean,content:"Add your thoughts here.\n"})});const n=result.note;note={id:n.id,title:n.title,content:n.content,createdAt:n.created_at||new Date().toISOString(),updatedAt:n.updated_at};}else note={id:id(),title:clean,content:"Add your thoughts here.\n",createdAt:new Date().toISOString()};const notes=read("knowledge-vault");notes.unshift(note);if(!write("knowledge-vault",notes))throw new Error("Local vault storage is full.");renderVault();renderVaultGraph();const search=$("#vault-search");if(search)search.value=clean;renderVault();const card=[...document.querySelectorAll(".vault-note")].find(el=>el.dataset.noteTitle===clean);card?.scrollIntoView({behavior:"smooth",block:"nearest"});const edit=card?.querySelector(".vault-note-edit");edit?.click();status("#vault-status","Created “"+clean+"”. Add content to complete the note.");}catch(error){status("#vault-status","Could not create linked note: "+error.message,true);}}
function appendVaultContent(container,note,index){const text=String(note.content||"");const pattern=/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g;let cursor=0,match;while((match=pattern.exec(text))){if(match.index>cursor)container.append(document.createTextNode(text.slice(cursor,match.index)));const title=match[1].trim(),target=index.get(title.toLowerCase()),link=document.createElement("button");link.type="button";link.className=target?"vault-inline-link":"vault-inline-link is-unresolved";link.textContent=match[2]?.trim()||title;link.title=target?"Open linked note: "+target.title:"Create missing note: "+title;if(target)link.addEventListener("click",()=>focusVaultNote(target.title));else link.addEventListener("click",()=>createVaultNoteFromLink(title));container.append(link);cursor=pattern.lastIndex;}if(cursor<text.length)container.append(document.createTextNode(text.slice(cursor)));}
function vaultTags(note){return [...new Set([...String(note.content||"").matchAll(/(?:^|\s)#([\p{L}\p{N}_-]{2,40})/gu)].map(m=>m[1].toLowerCase()))];}
function focusVaultNote(title){const search=$("#vault-search");if(search){search.value=title;renderVault();}const card=[...document.querySelectorAll(".vault-note")].find(el=>el.dataset.noteTitle===title);card?.scrollIntoView({behavior:"smooth",block:"nearest"});}
function renderVault(){
 const root=$("#vault-list");if(!root)return;root.replaceChildren();
 const all=read("knowledge-vault"),q=($("#vault-search")?.value||"").trim().toLowerCase();
 const index=new Map(all.map(n=>[String(n.title||"").trim().toLowerCase(),n]));
 let notes=all.filter(n=>(String(n.title||"")+" "+String(n.content||"")+" "+vaultTags(n).join(" ")).toLowerCase().includes(q));const sort=$("#vault-sort")?.value||"updated";if(sort==="alpha")notes.sort((a,b)=>String(a.title||"").localeCompare(String(b.title||"")));else if(sort==="linked")notes.sort((a,b)=>{const degree=n=>all.filter(other=>other.id!==n.id&&vaultWikiRefs(other).some(ref=>ref.toLowerCase()===String(n.title||"").toLowerCase())).length+vaultWikiRefs(n).filter(ref=>index.has(ref.toLowerCase())).length;return degree(b)-degree(a);});else notes.sort((a,b)=>new Date(b.updatedAt||b.createdAt||0)-new Date(a.updatedAt||a.createdAt||0));
 const inspector=$("#vault-link-inspector");if(inspector){inspector.replaceChildren();const total=document.createElement("small");const unresolved=all.flatMap(n=>vaultWikiRefs(n).filter(ref=>!index.has(ref.toLowerCase())).map(ref=>({from:n.title,to:ref})));total.textContent=all.length+" notes · "+all.reduce((sum,n)=>sum+vaultWikiRefs(n).filter(ref=>index.has(ref.toLowerCase())).length,0)+" outgoing links · "+unresolved.length+" unresolved references";inspector.append(total);if(unresolved.length){const details=document.createElement("details"),summary=document.createElement("summary");summary.textContent="Unresolved links ("+unresolved.length+")";const list=document.createElement("div");list.className="vault-unresolved-list";unresolved.slice(0,30).forEach(ref=>{const chip=document.createElement("button");chip.type="button";chip.textContent=ref.from+" → "+ref.to;chip.title="Create missing note: "+ref.to;chip.className="vault-unresolved-link";chip.addEventListener("click",()=>createVaultNoteFromLink(ref.to));list.append(chip);});details.append(summary,list);inspector.append(details);}}
 if(!notes.length){const p=document.createElement("p");p.className="muted";p.textContent="No matching notes yet.";root.append(p);return;}
 for(const note of notes){
  const card=document.createElement("article");card.className="vault-note";card.dataset.noteTitle=note.title;
  const heading=document.createElement("b");heading.textContent=note.title;
  const body=document.createElement("p");body.className="vault-note-content";appendVaultContent(body,note,index);
  const refs=vaultWikiRefs(note),targets=refs.map(ref=>index.get(ref.toLowerCase())).filter(Boolean);
  const backlinks=all.filter(other=>other.id!==note.id&&vaultWikiRefs(other).some(ref=>ref.toLowerCase()===String(note.title||"").trim().toLowerCase()));
  const meta=document.createElement("small");meta.textContent="Saved "+(note.createdAt?new Date(note.createdAt).toLocaleString():"on this device")+" · "+targets.length+" linked · "+backlinks.length+" backlinks";
  const relations=document.createElement("div");relations.className="vault-note-relations";
  [...new Map([...targets,...backlinks].map(n=>[n.id,n])).values()].slice(0,12).forEach(related=>{const chip=document.createElement("button");chip.type="button";chip.className="vault-link-chip";chip.textContent=(targets.some(n=>n.id===related.id)?"↗ ":"↙ ")+related.title;chip.addEventListener("click",()=>focusVaultNote(related.title));relations.append(chip);});
  const tags=vaultTags(note);if(tags.length){const tagRow=document.createElement("div");tagRow.className="vault-tag-row";tags.forEach(tag=>{const chip=document.createElement("button");chip.type="button";chip.className="vault-tag";chip.textContent="#"+tag;chip.addEventListener("click",()=>{const search=$("#vault-search");if(search){search.value="#"+tag;renderVault();}});tagRow.append(chip);});relations.append(tagRow);}
  const actions=document.createElement("div");actions.className="intelligence-actions";
  const use=document.createElement("button");use.type="button";use.className="button button-quiet";use.textContent="Use in AI chat";use.addEventListener("click",()=>sendToChat("Use this saved knowledge as project context. Distinguish the note's claims from independently verified facts.\n\n"+note.title+"\n"+note.content));
  const edit=document.createElement("button");edit.type="button";edit.className="button button-quiet";edit.textContent="Edit";edit.classList.add("vault-note-edit");edit.addEventListener("click",()=>{const form=$("#vault-form");if(!form)return;$("#vault-title").value=note.title;$("#vault-content").value=note.content;form.dataset.editingId=note.id;const submit=form.querySelector('button[type="submit"]');if(submit)submit.textContent="Update note";const cancel=$("#vault-cancel-edit");if(cancel)cancel.hidden=false;form.scrollIntoView({behavior:"smooth",block:"center"});$("#vault-title").focus();status("#vault-status","Editing “"+note.title+"”. Save to apply your changes.");});const del=document.createElement("button");del.type="button";del.className="button button-danger";del.textContent="Delete";del.addEventListener("click",()=>{if(!confirm("Delete this knowledge note?"))return;(async()=>{try{if(window.aetherApi)await window.aetherApi("/api/knowledge/"+encodeURIComponent(note.id),{method:"DELETE"});write("knowledge-vault",read("knowledge-vault").filter(x=>x.id!==note.id));renderVault();renderVaultGraph();status("#vault-status","Note deleted.");}catch(error){status("#vault-status","Could not delete note: "+error.message,true);}})();});
  actions.append(use,edit,del);card.append(heading,body,meta);if(relations.childElementCount)card.append(relations);card.append(actions);root.append(card);
 }
}
function renderResearch(){const root=$("#research-list");if(!root)return;root.replaceChildren();const items=read("research-queue");if(!items.length){const p=document.createElement("p");p.className="muted";p.textContent="Your research queue is empty.";root.append(p);return;}for(const item of items){const row=document.createElement("article");row.className="research-item";const copy=document.createElement("div");const link=document.createElement("a");link.href=item.url;link.target="_blank";link.rel="noopener noreferrer";link.textContent=item.url;const goal=document.createElement("p");goal.textContent=item.goal||"General research";copy.append(link,goal);const actions=document.createElement("div");actions.className="intelligence-actions";const ask=document.createElement("button");ask.type="button";ask.className="button button-primary";ask.textContent="Prepare AI research";ask.addEventListener("click",()=>sendToChat("Research request: "+(item.goal||"Analyze this source")+".\\nSource URL: "+item.url+"\\nFirst determine whether you can actually access this source. If not, ask me to provide its contents. Do not invent page contents or citations. Summarize claims, uncertainties, and source details."));const remove=document.createElement("button");remove.type="button";remove.className="button button-danger";remove.textContent="Remove";remove.addEventListener("click",()=>{write("research-queue",read("research-queue").filter(x=>x.id!==item.id));renderResearch();});actions.append(ask,remove);row.append(copy,actions);root.append(row);}}
function sendToChat(prompt){const result=prepareChatHandoff(prompt);if(result==="missing"){status("#research-status","Open AI Chat to use this action.",true);return;}status("#research-status",result==="preserved"?"Your existing chat draft was preserved. The research brief was not sent.":"Research brief prepared. Review it, then press Send in AI Chat.");}
$("#vault-form")?.addEventListener("submit",async event=>{event.preventDefault();const form=event.currentTarget,title=$("#vault-title").value.trim(),content=$("#vault-content").value.trim(),editingId=form.dataset.editingId;if(!title||!content)return;try{let note;if(window.aetherApi){const result=await window.aetherApi(editingId?"/api/knowledge/"+encodeURIComponent(editingId):"/api/knowledge",{method:editingId?"PUT":"POST",body:JSON.stringify({title,content})});const n=result.note;note={id:n.id,title:n.title,content:n.content,createdAt:n.created_at||new Date().toISOString(),updatedAt:n.updated_at};}else{note={id:editingId||id(),title,content,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};}const notes=read("knowledge-vault").filter(x=>x.id!==note.id);notes.unshift(note);if(!write("knowledge-vault",notes)){status("#vault-status","Saved to your account, but the local agent cache is full. Refresh the vault to sync.",true);return;}form.reset();delete form.dataset.editingId;const submit=form.querySelector('button[type="submit"]');if(submit)submit.textContent="Save to vault";const cancel=$("#vault-cancel-edit");if(cancel)cancel.hidden=true;status("#vault-status",editingId?"Note updated and synced.":window.aetherApi?"Saved securely to your account and synced to this device.":"Saved locally on this device.");renderVault();renderVaultGraph();}catch(error){status("#vault-status","Could not save note: "+error.message,true);}});
$("#vault-cancel-edit")?.addEventListener("click",()=>{const form=$("#vault-form");if(!form)return;form.reset();delete form.dataset.editingId;const submit=form.querySelector("button[type=\"submit\"]");if(submit)submit.textContent="Save to vault";$("#vault-cancel-edit").hidden=true;status("#vault-status","Edit cancelled.");});
$("#vault-search")?.addEventListener("input",renderVault);
$("#vault-sort")?.addEventListener("change",renderVault);
async function loadVaultMemoryPreference(){
 const toggle=$("#vault-memory-enabled");if(!toggle)return;
 if(!window.aetherApi){toggle.checked=false;toggle.disabled=true;return;}
 try{const prefs=await window.aetherApi("/api/knowledge/preferences");toggle.checked=prefs.enabled===true;toggle.disabled=false;}
 catch(error){toggle.checked=false;toggle.disabled=true;status("#vault-status","Could not load shared-memory permission. AI chats will not use vault notes.",true);}
}
$("#vault-memory-enabled")?.addEventListener("change",async event=>{
 const toggle=event.currentTarget,desired=toggle.checked;toggle.disabled=true;
 try{const prefs=await window.aetherApi("/api/knowledge/preferences",{method:"PUT",body:JSON.stringify({enabled:desired})});toggle.checked=prefs.enabled===true;status("#vault-status",toggle.checked?"Shared vault context enabled for AI chats.":"Shared vault context disabled. Saved notes remain in your vault.");}
 catch(error){toggle.checked=!desired;status("#vault-status","Could not update shared-memory permission: "+error.message,true);}
 finally{toggle.disabled=false;}
});

function noteLinks(note,notes){const matches=[...String(note.content||"").matchAll(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g)];return [...new Set(matches.map(m=>m[1].trim().toLowerCase()).filter(Boolean))].map(title=>notes.find(n=>n.title.trim().toLowerCase()===title)).filter(Boolean);}
function renderVaultGraph(){
 const root=$("#vault-graph");if(!root)return;root.replaceChildren();
 const all=read("knowledge-vault"),notes=all.slice(0,80);
 if(!notes.length){root.textContent="Add notes to begin connecting ideas.";return;}
 const width=960,height=520,cx=width/2,cy=height/2,ns=notes;
 const byTitle=new Map(ns.map((n,i)=>[String(n.title||"").trim().toLowerCase(),i]));
 const links=[];
 ns.forEach((note,i)=>noteLinks(note,all).forEach(target=>{const j=byTitle.get(String(target.title||"").trim().toLowerCase());if(Number.isInteger(j)&&j!==i&&!links.some(e=>e.a===Math.min(i,j)&&e.b===Math.max(i,j)))links.push({a:Math.min(i,j),b:Math.max(i,j)});}));
 const nodes=ns.map((note,i)=>{const angle=i*2.399963229728653,r=70+Math.sqrt(i+1)*29;return{x:cx+Math.cos(angle)*r,y:cy+Math.sin(angle)*r,vx:0,vy:0,note,degree:0};});
 links.forEach(e=>{nodes[e.a].degree++;nodes[e.b].degree++;});
 // A small deterministic force layout keeps the graph legible without a heavy library.
 for(let step=0;step<115;step++){
  const alpha=1-step/120;
  for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
   const a=nodes[i],b=nodes[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),force=1450/(d*d);
   a.vx-=dx/d*force;a.vy-=dy/d*force;b.vx+=dx/d*force;b.vy+=dy/d*force;
  }
  links.forEach(e=>{const a=nodes[e.a],b=nodes[e.b],dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),force=(d-118)*.012*alpha;a.vx+=dx/d*force;a.vy+=dy/d*force;b.vx-=dx/d*force;b.vy-=dy/d*force;});
  nodes.forEach(n=>{n.vx+=(cx-n.x)*.0009;n.vy+=(cy-n.y)*.0009;n.vx*=.82;n.vy*=.82;n.x=Math.max(38,Math.min(width-38,n.x+n.vx*alpha));n.y=Math.max(42,Math.min(height-44,n.y+n.vy*alpha));});
 }
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 "+width+" "+height);svg.setAttribute("role","group");svg.setAttribute("aria-label","Interactive knowledge graph. Select a note to find it in your vault.");
 const defs=document.createElementNS(svg.namespaceURI,"defs"),gradient=document.createElementNS(svg.namespaceURI,"radialGradient");gradient.id="vault-node-glow";gradient.innerHTML='<stop offset="0%" stop-color="#a4ffe0" stop-opacity=".95"/><stop offset="100%" stop-color="#5acdbb" stop-opacity=".12"/>';defs.append(gradient);svg.append(defs);
 const edgeLayer=document.createElementNS(svg.namespaceURI,"g");edgeLayer.setAttribute("class","vault-graph-edges");
 links.forEach(e=>{const a=nodes[e.a],b=nodes[e.b],line=document.createElementNS(svg.namespaceURI,"line");line.setAttribute("x1",a.x);line.setAttribute("y1",a.y);line.setAttribute("x2",b.x);line.setAttribute("y2",b.y);line.setAttribute("class","vault-graph-link");edgeLayer.append(line);});
 svg.append(edgeLayer);
 nodes.forEach((node,i)=>{const group=document.createElementNS(svg.namespaceURI,"g");group.setAttribute("class","vault-graph-node");group.setAttribute("transform","translate("+node.x+" "+node.y+")");group.setAttribute("role","button");group.setAttribute("tabindex","0");group.setAttribute("aria-label","Find note: "+node.note.title);
  const glow=document.createElementNS(svg.namespaceURI,"circle");glow.setAttribute("r",String(12+Math.min(7,node.degree*1.6)));glow.setAttribute("class","vault-graph-glow");
  const circle=document.createElementNS(svg.namespaceURI,"circle");circle.setAttribute("r",String(4.5+Math.min(3,node.degree)));circle.setAttribute("class","vault-graph-dot");
  const label=document.createElementNS(svg.namespaceURI,"text");label.setAttribute("y","23");label.setAttribute("text-anchor","middle");label.setAttribute("class","vault-graph-label");const title=String(node.note.title||"Untitled");label.textContent=title.length>25?title.slice(0,23)+"…":title;
  const tip=document.createElementNS(svg.namespaceURI,"title");tip.textContent=title+" · "+node.degree+" linked note"+(node.degree===1?"":"s");group.append(glow,circle,label,tip);
  const focus=()=>{const search=$("#vault-search");if(search){search.value=node.note.title;renderVault();status("#vault-status","Focused graph on “"+node.note.title+"”.");}};
  group.addEventListener("click",focus);group.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();focus();}});
  svg.append(group);
 });
 root.append(svg);
 const footer=document.createElement("div");footer.className="vault-graph-meta";footer.textContent=notes.length+" notes · "+links.length+" explicit wikilinks · Select a node to find its note"+(all.length>notes.length?" · Showing first 80 notes":"");root.append(footer);
}
function markdownForNote(note){const title=String(note.title||"Untitled").replace(/\n/g," ").trim(),date=note.updatedAt||note.createdAt||new Date().toISOString();return "---\ntitle: "+JSON.stringify(title)+"\ndate: "+JSON.stringify(date)+"\nsource: aether-vault\n---\n\n"+String(note.content||"").trim()+"\n";}
$("#vault-export")?.addEventListener("click",()=>{const notes=read("knowledge-vault");if(!notes.length){status("#vault-status","There are no notes to export.",true);return;}const files=notes.map(n=>({name:(String(n.title||"note").replace(/[^a-z0-9-_]+/gi,"-").replace(/^-|-$/g,"").slice(0,70)||"note")+".md",content:markdownForNote(n)}));const bundle=files.map(f=>"<!-- "+f.name+" -->\n"+f.content).join("\n\n---\n\n");const blob=new Blob([bundle],{type:"text/markdown;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="aether-vault-export.md";a.click();URL.revokeObjectURL(url);status("#vault-status",notes.length+" Markdown notes exported.");});
function vaultTitleKey(title){return String(title||"").trim().toLowerCase();}
function parseVaultMarkdown(fileName,text){
 let content=String(text||"").replace(/^\uFEFF/,""),title=String(fileName||"note").split(/[\\/]/).pop()||"note";
 title=title.replace(/\.(md|markdown)$/i,"").trim()||"Untitled";
 const frontmatter=content.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
 if(frontmatter){
  const match=frontmatter[1].match(/^title:[ \t]*(?:"([^"]+)"|'([^']+)'|(.+?))[ \t]*\r?$/m);
  const value=(match?.[1]||match?.[2]||match?.[3]||"").trim();
  if(value)title=value;
  content=content.slice(frontmatter[0].length);
 }
 title=title.replace(/[\r\n\t]/g," ").trim()||"Untitled";
 const noteContent=content.trim();
 return {title:title.slice(0,100),content:noteContent.slice(0,8000),truncated:noteContent.length>8000,empty:!noteContent};
}
async function importVaultFiles(input){
 const files=[...input.files||[]];
 if(!files.length)return;
 const cloud=typeof window.aetherApi==="function";
 const knownTitles=new Set(read("knowledge-vault").map(n=>vaultTitleKey(n.title)).filter(Boolean));
 let imported=0,skipped=0,duplicates=0,shortened=0,oversized=0,cacheWarnings=0,failed=false,failureMessage="";
 try{
  for(const file of files){
   if(!/\.(md|markdown)$/i.test(file.name)){skipped++;continue;}
   if(file.size>500000){skipped++;oversized++;continue;}
   try{
    const parsed=parseVaultMarkdown(file.name,await file.text());
    if(parsed.empty){skipped++;continue;}
    const titleKey=vaultTitleKey(parsed.title);
    if(knownTitles.has(titleKey)){duplicates++;skipped++;continue;}
    if(parsed.truncated)shortened++;
    let note;
    if(cloud){
     const result=await window.aetherApi("/api/knowledge",{method:"POST",body:JSON.stringify({title:parsed.title,content:parsed.content})});
     const n=result?.note;
     if(!n||typeof n.id!=="string"||typeof n.title!=="string"||typeof n.content!=="string")throw new Error("The server returned an invalid note response.");
     note={id:n.id,title:n.title,content:n.content,createdAt:n.created_at||new Date().toISOString(),updatedAt:n.updated_at||new Date().toISOString()};
    }else{
     const now=new Date().toISOString();
     note={id:id(),title:parsed.title,content:parsed.content,createdAt:now,updatedAt:now};
    }
    const storedTitleKey=vaultTitleKey(note.title),notes=read("knowledge-vault");
    const next=[note,...notes.filter(n=>String(n.id)!==String(note.id)&&vaultTitleKey(n.title)!==storedTitleKey)];
    if(!write("knowledge-vault",next)){
     if(cloud)cacheWarnings++;
     else throw new Error("Local vault storage is full; the note was not imported.");
    }
    knownTitles.add(storedTitleKey);
    imported++;
   }catch(error){failed=true;failureMessage=error.message;break;}
  }
 }finally{
  renderVault();renderVaultGraph();
  const messages=[imported+" Markdown note"+(imported===1?"":"s")+" imported"];
  if(skipped)messages.push(skipped+" skipped");
  if(duplicates)messages.push(duplicates+" duplicate"+(duplicates===1?"":"s"));
  if(oversized)messages.push(oversized+" over 500 KB");
  if(shortened)messages.push(shortened+" shortened to 8,000 characters");
  if(cacheWarnings)messages.push(cacheWarnings+" saved to your account but not cached locally");
  if(failureMessage)messages.push("Import stopped: "+failureMessage);
  status("#vault-status",messages.join(" · "),failed||cacheWarnings>0);
  input.value="";
 }
}
for(const selector of ["#vault-import","#vault-folder-import"]){
 $(selector)?.addEventListener("change",event=>{void importVaultFiles(event.currentTarget);});
}
$("#vault-graph-toggle")?.addEventListener("click",event=>{const root=$("#vault-graph"),open=root.classList.toggle("hidden")===false;event.currentTarget.setAttribute("aria-expanded",String(open));event.currentTarget.textContent=open?"Hide knowledge graph":"Knowledge graph";if(open)renderVaultGraph();});

$("#research-form")?.addEventListener("submit",event=>{event.preventDefault();const url=safePublicUrl($("#research-url").value.trim());if(!url){status("#research-status","Enter a valid public HTTP(S) URL. Local/private network addresses are not accepted.",true);return;}if(!$("#research-permission").checked){status("#research-status","Confirm that you have permission to use this page.",true);return;}const items=read("research-queue");items.unshift({id:id(),url,goal:$("#research-goal").value.trim(),createdAt:new Date().toISOString()});if(!write("research-queue",items)){status("#research-status","Could not save the research queue. Browser storage may be full.",true);return;}event.currentTarget.reset();status("#research-status","URL saved. No page has been crawled or sent anywhere yet.");renderResearch();});
$("#local-ai-test")?.addEventListener("click",async event=>{const button=event.currentTarget;let endpoint;try{endpoint=new URL($("#local-ai-endpoint").value.trim());}catch{status("#local-ai-status","Enter a valid LM Studio local API endpoint.",true);return;}if(endpoint.protocol!=="http:"||!["localhost","127.0.0.1","[::1]"].includes(endpoint.hostname)){status("#local-ai-status","For safety, this test only accepts an HTTP localhost endpoint.",true);return;}button.disabled=true;status("#local-ai-status","Checking the local model server…");try{const response=await fetch(endpoint.href,{method:"GET",headers:{Accept:"application/json"}});if(!response.ok)throw new Error("Server responded with HTTP "+response.status);const data=await response.json();const models=Array.isArray(data.data)?data.data:[];status("#local-ai-status",models.length?"Local server responded. Models found: "+models.map(x=>x.id).slice(0,5).join(", "):"Local server responded, but no model list was returned. Check the LM Studio server.");}catch(error){status("#local-ai-status","Could not reach LM Studio. Start its local server, enable local network/CORS access if requested, and try from the same computer. "+error.message,true);}finally{button.disabled=false;}});
async function loadAetherCoreStatus(){
 const el=$("#aether-core-status");if(!el||!window.aetherApi)return;
 try{
  const data=await window.aetherApi("/api/aether/status");
  const profiles=Object.entries(data.profiles||{}).filter(([,model])=>Boolean(model)).map(([lane,model])=>lane+": "+model);
  const fallback=data.modelFallback?" · COMPATIBILITY FALLBACK · "+data.configuredModel+" → "+data.model:"";
  if(data.reachable){el.textContent="MODEL CATALOG REACHABLE · "+data.model+" · chat generation still needs a live smoke test"+(profiles.length?" · specialists: "+profiles.join(", "):" · specialist profiles use the default model")+fallback;el.classList.remove("error");}
  else if(data.configured){el.textContent="MODEL HOST UNREACHABLE · Your Ollama or vLLM server is configured, but the AETHER server cannot reach it. Check that it is running and its authenticated HTTPS endpoint is accessible."+fallback;el.classList.add("error");}
  else{el.textContent="FREE LOCAL SETUP REQUIRED · Start Ollama or vLLM on your own machine/server, then set AETHER_MODEL_BASE_URL and AETHER_MODEL_NAME on the AETHER server. No personal AI-provider key is needed for a local runtime. Open the guide below.";el.classList.add("error");}
 }catch(error){el.textContent="Could not check AETHER Core status: "+error.message;el.classList.add("error");}
}
const aetherTestButton=$("#aether-core-test");
aetherTestButton?.addEventListener("click",async()=>{
 const statusEl=$("#aether-core-status");
 if(!window.aetherApi||!statusEl)return;
 aetherTestButton.disabled=true;
 aetherTestButton.textContent="Testing model…";
 statusEl.textContent="Sending a live generation test to AETHER Core…";
 statusEl.classList.remove("error");
 try{
  const result=await window.aetherApi("/api/aether/test",{method:"POST"});
  statusEl.textContent=result.ok
   ?"GENERATION VERIFIED · "+result.model+" · "+result.latencyMs+" ms"
   :"MODEL RESPONDED · expected test token not returned · "+result.model+" · "+result.latencyMs+" ms · "+result.response;
  statusEl.classList.toggle("error",!result.ok);
 }catch(error){
  statusEl.textContent="GENERATION TEST FAILED · "+error.message;
  statusEl.classList.add("error");
 }finally{
  aetherTestButton.disabled=false;
  aetherTestButton.textContent="Test model generation";
 }
});
let intelligenceBooted=false;
function ensureIntelligence(){
 if(intelligenceBooted)return;
 intelligenceBooted=true;
 renderVault();renderVaultGraph();renderResearch();
 if(window.aetherApi){void syncVault();void loadVaultMemoryPreference();void loadAetherCoreStatus();}
}
window.addEventListener("aether:workspace-ready",()=>{if(!$("#intelligence-section")?.classList.contains("hidden"))ensureIntelligence();});
window.addEventListener("aether:section-activated",event=>{if(event.detail?.sectionId==="intelligence-section")ensureIntelligence();});
window.addEventListener("aether:workspace-hidden",()=>{intelligenceBooted=false;});
// Cloud data is requested only when Intelligence is first opened.
