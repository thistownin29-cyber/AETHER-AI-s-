const tools=[
 {name:"ChatGPT",url:"https://chatgpt.com/",category:"AI_CHATBOTS_AND_ASSISTANTS",workflow:"Research",fn:"General LLM for prompts, scripts, hooks, and chat",platform:"Cross-platform: web, desktop and mobile"},
 {name:"Google Gemini",url:"https://gemini.google.com/",category:"AI_CHATBOTS_AND_ASSISTANTS",workflow:"Research",fn:"Multimodal LLM for image generation, research, and app prototyping",platform:"Web-first; native app coverage not checked"},
 {name:"Claude",url:"https://claude.ai/",category:"AI_CHATBOTS_AND_ASSISTANTS",workflow:"Research",fn:"LLM for writing, coding, and file/presentation generation",platform:"Web-first; native app coverage not checked"},
 {name:"Grok",url:"https://grok.com/",category:"AI_CHATBOTS_AND_ASSISTANTS",workflow:"Research",fn:"LLM for real-time social updates and quick media generation",platform:"Web-first; native app coverage not checked"},
 {name:"Perplexity",url:"https://www.perplexity.ai/",category:"AI_CHATBOTS_AND_ASSISTANTS",workflow:"Research",fn:"Answer engine with citations for web research",platform:"Web-first; native app coverage not checked"},
 {name:"DeepSeek",url:"https://chat.deepseek.com/",category:"AI_CHATBOTS_AND_ASSISTANTS",workflow:"Research",fn:"Open-source-oriented LLM with reasoning modes",platform:"Web-first; native app coverage not checked"},
 {name:"Poe",url:"https://poe.com/",category:"AI_CHATBOTS_AND_ASSISTANTS",workflow:"Research",fn:"Multi-model aggregator interface",platform:"Web-first; native app coverage not checked"},
 {name:"CapCut",url:"https://www.capcut.com/",category:"TIKTOK_VIDEO_AND_DESIGN_TOOLS",workflow:"Content Creation",fn:"Short-form video editor with templates, captions, AI voices, and TikTok export",platform:"Cross-platform: web, desktop and mobile"},
 {name:"OpusClip",url:"https://www.opus.pro/",category:"TIKTOK_VIDEO_AND_DESIGN_TOOLS",workflow:"Content Creation",fn:"Repurposes long-form video into vertical 9:16 clips with captions",platform:"Web-first; native app coverage not checked"},
 {name:"HeyGen",url:"https://www.heygen.com/",category:"TIKTOK_VIDEO_AND_DESIGN_TOOLS",workflow:"Content Creation",fn:"AI talking-head avatars and lip-sync video generation",platform:"Web-first; native app coverage not checked"},
 {name:"invideo AI",url:"https://invideo.io/",category:"TIKTOK_VIDEO_AND_DESIGN_TOOLS",workflow:"Content Creation",fn:"Prompt-to-video generator for faceless short-form content",platform:"Web-first; native app coverage not checked"},
 {name:"VEED",url:"https://www.veed.io/",category:"TIKTOK_VIDEO_AND_DESIGN_TOOLS",workflow:"Content Creation",fn:"Browser video editor for subtitles, resizing, and avatars",platform:"Cross-platform: browser and iOS/iPadOS"},
 {name:"Canva",url:"https://www.canva.com/",category:"TIKTOK_VIDEO_AND_DESIGN_TOOLS",workflow:"Content Creation",fn:"Graphic and carousel design with AI layout tools",platform:"Web-first; native app coverage not checked"},
 {name:"Creatify AI",url:"https://creatify.ai/",category:"TIKTOK_VIDEO_AND_DESIGN_TOOLS",workflow:"Content Creation",fn:"Ad generator turning product URLs into UGC-style videos",platform:"Web-first; native app coverage not checked"},
 {name:"astrocortex",url:"https://eightclothing.de/pages/astrocortex",category:"3D_AND_VISUAL_SECOND_BRAIN",workflow:"Local PKM",fn:"Mac Markdown notes/journal app with 3D universe/brain view and 9:16 video export",platform:"MAC-ONLY: macOS 14+; no iPhone or Windows version"},
 {name:"Obsidian",url:"https://obsidian.md/",category:"3D_AND_VISUAL_SECOND_BRAIN",workflow:"Local PKM",fn:"Local Markdown vault with backlinks, graph view, and plugins",platform:"Cross-platform: Windows, macOS, Linux, iOS and Android"},
 {name:"Cortex Graph (Obsidian plugin)",url:"https://www.obsidianstats.com/plugins/cortex-graph",category:"3D_AND_VISUAL_SECOND_BRAIN",workflow:"Local PKM",fn:"3D graph visualization plugin for Obsidian",platform:"Host-dependent; plugin listing says desktop and mobile support"},
 {name:"Cortex (GitHub plugin)",url:"https://github.com/A21-devs/cortex",category:"3D_AND_VISUAL_SECOND_BRAIN",workflow:"Local PKM",fn:"3D particle brain visualization plugin",platform:"Host-dependent; confirm compatibility against the repository before installation"},
 {name:"Heptabase",url:"https://heptabase.com/",category:"3D_AND_VISUAL_SECOND_BRAIN",workflow:"Local PKM",fn:"Visual notes with infinite whiteboards and PDF annotation",platform:"Cross-platform: macOS, Windows, Linux, iOS and Android"},
 {name:"TheBrain",url:"https://www.thebrain.com/",category:"3D_AND_VISUAL_SECOND_BRAIN",workflow:"Local PKM",fn:"Networked visual mind-map knowledge base",platform:"Cross-platform: Windows, macOS, Linux, iOS, Android and web"},
 {name:"Notion",url:"https://www.notion.so/",category:"NOTES_AND_PKM_ALTERNATIVES",workflow:"Local PKM",fn:"Docs, databases, and workspace AI",platform:"Cross-platform: web, Mac, Windows, iOS and Android"},
 {name:"Logseq",url:"https://logseq.com/",category:"NOTES_AND_PKM_ALTERNATIVES",workflow:"Local PKM",fn:"Open-source local-first outliner and daily journal",platform:"Cross-platform: macOS, Windows, Linux, iOS and Android"},
 {name:"Capacities",url:"https://capacities.io/",category:"NOTES_AND_PKM_ALTERNATIVES",workflow:"Local PKM",fn:"Object-based note system with AI integrations",platform:"Cross-platform: web, Mac, Windows, Linux, iOS and Android"},
 {name:"AFFiNE",url:"https://affine.pro/",category:"NOTES_AND_PKM_ALTERNATIVES",workflow:"Local PKM",fn:"Open-source docs, databases, and whiteboard workspace",platform:"Desktop and web; official FAQ says no mobile app currently"},
 {name:"Anytype",url:"https://anytype.io/",category:"NOTES_AND_PKM_ALTERNATIVES",workflow:"Local PKM",fn:"Local-first encrypted object-based knowledge app",platform:"Cross-platform: Mac, Windows, Linux, iOS and Android"},
 {name:"Tana",url:"https://tana.inc/",category:"NOTES_AND_PKM_ALTERNATIVES",workflow:"Local PKM",fn:"Outliner using AI and structured tags/databases",platform:"Cross-platform: Mac, Windows, Linux and web; mobile browser, no native mobile app listed"},
 {name:"Reflect",url:"https://reflect.app/",category:"NOTES_AND_PKM_ALTERNATIVES",workflow:"Local PKM",fn:"Minimal backlinked notes with AI transcription",platform:"Cross-platform: Mac, Windows, Linux, iPhone and iPad"},
 {name:"RemNote",url:"https://www.remnote.com/",category:"NOTES_AND_PKM_ALTERNATIVES",workflow:"Local PKM",fn:"Spaced-repetition study notes with AI assistance",platform:"Cross-platform: web, desktop, iOS and Android"},
 {name:"Smart Connections",url:"https://smartconnections.app/",category:"OBSIDIAN_AI_PLUGINS",workflow:"Local PKM",fn:"Related-note retrieval and vault chat (supports local models)",platform:"Host-dependent; confirm mobile/local-model requirements"},
 {name:"Copilot for Obsidian",url:"https://www.obsidiancopilot.com/",category:"OBSIDIAN_AI_PLUGINS",workflow:"Local PKM",fn:"In-vault AI chat assistant",platform:"Host-dependent; confirm plugin and model requirements"}
];
const root=document.querySelector("#tools-directory-list");
const search=document.querySelector("#tools-directory-search");
const workflow=document.querySelector("#tools-directory-workflow");
const category=document.querySelector("#tools-directory-category");
const count=document.querySelector("#tools-directory-count");
const escapeText=value=>String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
function render(){
 if(!root)return;
 const q=(search?.value||"").trim().toLowerCase();
 const w=workflow?.value||"all";
 const c=category?.value||"all";
 const filtered=tools.filter(tool=>(w==="all"||tool.workflow===w)&&(c==="all"||tool.category===c)&&(!q||[tool.name,tool.fn,tool.category,tool.workflow,tool.platform].join(" ").toLowerCase().includes(q)));
 root.replaceChildren();
 if(count)count.textContent=filtered.length+" of "+tools.length+" tools";
 if(!filtered.length){root.textContent="No tools match those filters.";return;}
 const groups=["Content Creation","Research","Local PKM"];
 for(const group of groups){
  const items=filtered.filter(tool=>tool.workflow===group);
  if(!items.length)continue;
  const section=document.createElement("section");section.className="tools-directory-group";
  const heading=document.createElement("h2");heading.textContent=group+" · "+items.length;section.append(heading);
  const table=document.createElement("div");table.className="tools-directory-table";
  for(const tool of items){
   const card=document.createElement("article");card.className="tools-directory-item";
   const title=document.createElement("div");title.className="tools-directory-title";
   const name=document.createElement("strong");name.textContent=tool.name;
   const link=document.createElement("a");link.href=tool.url;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Open official site ↗";
   title.append(name,link);
   const desc=document.createElement("p");desc.textContent=tool.fn;
   const meta=document.createElement("div");meta.className="tools-directory-meta";
   const categoryTag=document.createElement("span");categoryTag.textContent=tool.category;
   const platformTag=document.createElement("span");platformTag.textContent=tool.platform;
   if(tool.platform.startsWith("MAC-ONLY"))platformTag.classList.add("mac-only");
   meta.append(categoryTag,platformTag);card.append(title,desc,meta);table.append(card);
  }
  section.append(table);root.append(section);
 }
}
let toolsDirectoryInitialized=false;
function ensureToolsDirectory(){if(toolsDirectoryInitialized)return;toolsDirectoryInitialized=true;render();}
[search,workflow,category].forEach(control=>control?.addEventListener("input",render));
[workflow,category].forEach(control=>control?.addEventListener("change",render));
window.addEventListener("aether:section-activated",event=>{if(event.detail?.sectionId==="tools-directory-section")ensureToolsDirectory();});
window.addEventListener("aether:workspace-ready",()=>{if(!document.querySelector("#tools-directory-section")?.classList.contains("hidden"))ensureToolsDirectory();});
window.addEventListener("aether:workspace-hidden",()=>{toolsDirectoryInitialized=false;});
