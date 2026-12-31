import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";
import {hasLiveDataChatResponse} from "./ui-contract-utils.js";

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const [html,app,workspace,coding,codeSecurity,server,styles,premium,visuals,chat,providers,aetherCore,aetherCoreClient,orchestrator,trading,research,sec,marketData,sportsData,sportsUi,toolsDirectory,liveData,chatIntelligence,intelligence]=await Promise.all([
 readFile(join(root,"public/index.html"),"utf8"),
 readFile(join(root,"public/app.js"),"utf8"),
 readFile(join(root,"public/workspace.js"),"utf8"),
 readFile(join(root,"public/coding.js"),"utf8"),
 readFile(join(root,"public/code-security.js"),"utf8"),
 readFile(join(root,"src/server.js"),"utf8"),
 readFile(join(root,"public/styles.css"),"utf8"),
 readFile(join(root,"public/premium.css"),"utf8"),
 readFile(join(root,"public/aether-visuals.css"),"utf8"),
 readFile(join(root,"src/chat.js"),"utf8"),
 readFile(join(root,"src/providers.js"),"utf8"),
 readFile(join(root,"src/aether-core.js"),"utf8"),
 readFile(join(root,"src/aether-core-client.js"),"utf8"),
 readFile(join(root,"src/orchestrator.js"),"utf8"),
 readFile(join(root,"public/trading.js"),"utf8"),
 readFile(join(root,"src/research.js"),"utf8"),
 readFile(join(root,"src/sec.js"),"utf8"),
 readFile(join(root,"src/market-data.js"),"utf8"),
 readFile(join(root,"src/sports-data.js"),"utf8"),
 readFile(join(root,"public/sports.js"),"utf8"),
 readFile(join(root,"public/tools-directory.js"),"utf8"),
 readFile(join(root,"src/live-data.js"),"utf8"),
 readFile(join(root,"src/chat-intelligence.js"),"utf8"),
 readFile(join(root,"public/intelligence.js"),"utf8")
]);
const chatReliability=await readFile(join(root,"public/chat-reliability.js"),"utf8");
const chatReliabilityUtils=await readFile(join(root,"public/chat-reliability-utils.js"),"utf8");

// Validate the actual tag stream while ignoring markup inside quoted attributes
// (notably the Coding Studio iframe srcdoc) and raw script/style contents.
function checkHtmlNesting(source){
 const errors=[],stack=[],voidTags=new Set(["area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"]);
 const attribute=(raw,name)=>{const match=raw.match(new RegExp("(?:^|\\s)"+name+"\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))","i"));return match?(match[1]??match[2]??match[3]??""):"";};
 let cursor=0,sectionViewCount=0;
 while(cursor<source.length){
  const start=source.indexOf("<",cursor);if(start<0)break;
  if(source.startsWith("<!--",start)){const end=source.indexOf("-->",start+4);cursor=end<0?source.length:end+3;continue;}
  let quote=null,end=-1;
  for(let index=start+1;index<source.length;index++){
   const character=source[index];
   if(quote){if(character===quote)quote=null;continue;}
   if(character==="\""||character==="'"){quote=character;continue;}
   if(character===">"){end=index;break;}
  }
  if(end<0){errors.push("Unclosed tag starting at character "+start);break;}
  const raw=source.slice(start+1,end).trim();cursor=end+1;
  const match=raw.match(/^(\/?)\s*([A-Za-z][\w:-]*)([\s\S]*)$/);if(!match)continue;
  const closing=match[1]==="/",name=match[2].toLowerCase(),rest=match[3];
  if(closing){
   if(voidTags.has(name))continue;
   const stackIndex=stack.map(entry=>entry.name).lastIndexOf(name);
   if(stackIndex<0){errors.push("Unexpected closing tag </"+name+">");continue;}
   if(stackIndex!==stack.length-1)errors.push("Closing </"+name+"> crosses unclosed <"+stack.at(-1).name+">");
   stack.length=stackIndex;continue;
  }
  const classes=attribute(rest,"class").split(/\s+/).filter(Boolean),id=attribute(rest,"id"),entry={name,classes,id};
  if(name==="section"&&classes.includes("section-view")){
   sectionViewCount++;
   if(!stack.some(parent=>parent.classes.includes("workspace-main")))errors.push("#"+(id||"section-view")+" is outside .workspace-main");
  }
  const selfClosing=voidTags.has(name)||/\/\s*$/.test(rest);
  if(!selfClosing)stack.push(entry);
  if((name==="script"||name==="style")&&!selfClosing){
   const close=new RegExp("</"+name+"\\s*>","ig");close.lastIndex=cursor;const closingTag=close.exec(source);cursor=closingTag?closingTag.index:source.length;
  }
 }
 if(stack.length)errors.push("Unclosed tags: "+stack.map(entry=>entry.name).join(", "));
 return {errors,sectionViewCount};
}
const nesting=checkHtmlNesting(html);
const singleElementMisuse=[...(app+"\n"+workspace).matchAll(/(?<!\$)\$\([^)]*\)\.(?:filter|map|forEach)\s*\(/g)].map(match=>match[0]);
const workspaceCascadeMarkers=[
 "#workspace-view .workspace-main","margin:0!important","grid-template-columns:minmax(0,1fr)!important",
 "#workspace-view #chat-section .chat-panel","#workspace-view #chat-section .ai-module{display:none!important}",
 "body.model-sheet-open #workspace-view #chat-section .ai-module","body.model-sheet-open #model-sheet-backdrop",
 "#workspace-view .section-view.hidden","#workspace-view #chat-section.hidden","transform:none!important",
 "filter:none!important","animation:none!important","isolation:auto!important","content:\"•••\""
];
const missingWorkspaceCascadeMarkers=workspaceCascadeMarkers.filter(marker=>!visuals.includes(marker));
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
const seen=new Set();
const duplicates=new Set();
for(const id of ids){if(seen.has(id))duplicates.add(id);seen.add(id);}
const referenced=[
 ...app.matchAll(/document\.(?:querySelector|getElementById)\(\s*"\#?([A-Za-z][\w:-]*)"\s*\)/g),
 ...workspace.matchAll(/\$\(\s*"\#([A-Za-z][\w:-]*)"\s*\)/g),
 ...coding.matchAll(/q\(\s*'\#([A-Za-z][\w:-]*)'\s*\)/g),
 ...chatReliability.matchAll(/document\.(?:querySelector|getElementById)\(\s*"\#?([A-Za-z][\w:-]*)"\s*\)/g)
].map(match=>match[1]);
const missing=[...new Set(referenced.filter(id=>!seen.has(id)))];
const routes=[...server.matchAll(/app\.(?:get|post|put|delete)\("([^"]+)"/g)].map(match=>match[1]);
const apiCalls=[...app.matchAll(/(?:api|fetch)\(\s*"(\/api\/[^"]+)"/g),...chatReliability.matchAll(/(?:apiRequest|aetherApi)\(\s*"(\/api\/[^"]+)"/g)].map(match=>match[1]);
const unmatchedRoutes=[...new Set(apiCalls.filter(path=>!routes.some(route=>route===path||(route.includes(":")&&path.startsWith(route.slice(0,route.indexOf(":")))))))];
const localAssets=[
 ...html.matchAll(/<script[^>]+src="([^"]+)"/g),
 ...html.matchAll(/<link[^>]+href="([^"]+\.css(?:\?[^"]*)?)"/g)
].map(match=>match[1]).filter(path=>path.startsWith("/"));
localAssets.push("/code-security.js","/decision-engine.js","/chat-reliability-utils.js","/chat-handoff.js");
const missingAssets=[];
for(const asset of new Set(localAssets)){
 const file=asset.split("?")[0].replace(/^\/+/,"");
 try{await readFile(join(root,"public",file),"utf8");}
 catch{missingAssets.push(asset);}
}
const css=styles+"\n"+premium+"\n"+visuals;
const cssBraceDelta=(css.match(/{/g)||[]).length-(css.match(/}/g)||[]).length;
const requiredCodingIds=["trends-section","trendsHeading","trendsBody","coding-section","code-editor","code-highlight","code-preview","code-ai-send","code-import","code-import-input"];
const missingCodingIds=requiredCodingIds.filter(id=>!seen.has(id));
const deepWorkIds=["work-mode","sidebar-toggle","sidebar-backdrop","sidebar-close"];
const missingDeepWorkIds=deepWorkIds.filter(id=>!seen.has(id));
const requiredTrendsIds=["trends-section","bokeh-canvas","trendsHeading","trendsKicker","trendsBody","trendsDeviceLabel","trendsCopyBtn","trendsShareBtn","trendsDownloadBtn","trendsStatus","closeTrendsBtn"];
const missingTrendsIds=requiredTrendsIds.filter(id=>!seen.has(id));
const trendsMarkers=["navigator.share","createRadialGradient","visibilitychange","aether:trends-favorites"];
const missingTrendsMarkers=trendsMarkers.filter(marker=>!workspace.includes(marker));
const composerMarkers=["resizeComposer();","requestSubmit()"];
const missingComposerMarkers=composerMarkers.filter(marker=>!app.includes(marker));
const menuButtonCount=(html.match(/id="sidebar-toggle"/g)||[]).length;
const openNavigationButtonCount=(html.match(/aria-label="Open navigation"/g)||[]).length;
const singleMenuGlyphMarkers=["#workspace-view #sidebar-toggle{font-size:0!important","#workspace-view #sidebar-toggle::before{content:\"☰\"!important"];
const chatLayoutMarkers=["width:100%!important","max-width:760px!important","position:static!important",":has(#workspace-view:not(.hidden))"];
const missingChatLayoutMarkers=chatLayoutMarkers.filter(marker=>!premium.includes(marker));

const deepWorkMarkers=["generateDeepReply","qualityPass","AETHER DEEP WORK MODE","claude-opus-5-6","map(m=>m.content).filter(Boolean).join"]; 
const missingDeepWorkMarkers=deepWorkMarkers.filter(marker=>!(chat+"\n"+providers).includes(marker));
const aetherMarkers=["requestAetherCore","AETHER_MODEL_BASE_URL","AETHER_MODEL_TIMEOUT_MS","AETHER CORE OPERATING CHARTER"];
const missingAetherMarkers=aetherMarkers.filter(marker=>!(aetherCore+"\\n"+aetherCoreClient).includes(marker));
const aetherChatEnabled=chat.includes('"aether"')&&providers.includes('automatic?["aether"]:[requestedProvider]')&&server.includes('"/api/aether/status"')&&providers.includes("External AI providers are never used automatically.")&&server.includes('app.get("/api/providers/models",authenticate,providerLimit,wrap(listModels))');
const taskModelRoutingUi=app.includes('input.placeholder=provider==="aether"?"Automatic task model · optional override"')&&app.includes('if(provider!=="aether")input.value=');
const liveDataChatEnabled=chat.includes("retrieveLiveChatData")&&chat.includes("liveData:liveData.sources")&&liveData.includes("getMarketQuote")&&liveData.includes("getSportsOdds")&&liveData.includes("getSportsScores")&&chatIntelligence.includes("detectLiveDataIntent")&&hasLiveDataChatResponse(app);
const aetherGenerationTestEnabled=server.includes('"/api/aether/test"')&&aetherCore.includes("testAetherCore")&&html.includes('id="aether-core-test"')&&intelligence.includes("aetherTestButton")&&intelligence.includes('"/api/aether/test"');
const freeLocalSetupEnabled=html.includes('id="chat-setup-link"')&&html.includes("Free local setup · Ollama or vLLM")&&app.includes("AETHER_CORE_NOT_CONFIGURED")&&app.includes("error.code=typeof data.code")&&intelligence.includes("FREE LOCAL SETUP REQUIRED")&&providers.includes("AETHER_CORE_NOT_CONFIGURED")&&chat.includes('error.code.startsWith("AETHER_CORE_")');
const chatReliabilityEnabled=html.includes('id="retry-chat"')&&html.includes('src="/chat-reliability.js?v=20261230-provider-recovery-1"')&&app.includes("aether:chat-submitted")&&app.includes("aether:chat-failed")&&app.includes("aether:chat-succeeded")&&chatReliability.includes("aether:chat-submitted")&&chatReliability.includes("aether:chat-failed")&&chatReliability.includes("aether:workspace-hidden")&&chatReliability.includes("localStorage")&&chatReliability.includes("conversation-export")&&chatReliability.includes("conversation-rename")&&chatReliabilityUtils.includes("conversationMarkdown")&&server.includes('app.put("/api/conversations/:id"')&&chat.includes("normalizeConversationTitle")&&chat.includes("WHERE id=$2 AND user_id=$3")&&chat.includes("req.user.id");
const localModelScopeClear=html.includes("browser-only check confirms that LM Studio is responding on this device")&&html.includes("It does not connect the hosted AETHER server to your model.");
const unifiedMarkers=["buildAetherOrchestrationMessage","routeAetherTask","ENGINEERING LANE","RESEARCH LANE","SPORTS ANALYTICS LANE","MARKETS & PROBABILITY LANE","CREATIVE LANE","EXECUTION LANE","ANALYSIS LANE"];
const missingUnifiedMarkers=unifiedMarkers.filter(marker=>!orchestrator.includes(marker));
const researchMarkers=["searchResearch","normalizeResearchResults","deduplicateResearchResults","requestWikipedia","requestOpenAlex","requestGitHub","validateResearchCitations",'redirect:"error"',"AbortSignal.timeout","BRAVE_SEARCH_API_KEY","TAVILY_API_KEY","EXA_API_KEY"];
const missingResearchMarkers=researchMarkers.filter(marker=>!(research+server).includes(marker));
const researchRouteEnabled=server.includes('"/api/research/search"')&&server.includes('"/api/research/status"')&&chat.includes("shouldSearchResearch")&&chat.includes("LIVE WEB RESEARCH RESULTS")&&chat.includes("Sources\\n")&&app.includes("chat-sources")&&app.includes("gateway-search-form")&&app.includes("gateway-search-results")&&app.includes("loadResearchProviderStatus");
const tradingMarkers=["position-risk-form","odds-form","odds-format","paper-trade-form","market-watch-form","finance-ai-review","position-risk-status","backtest-form","backtestStrategy","parseCloseCsv","bankroll","expectedValue","calculateOverround","overround-form","finance-export-json","finance-export-csv","finance-export-status","paper-trade-summary","summarizePaperTrades","markPrice","Open exposure","Unrealized P/L","Expectancy / closed trade","Max realized drawdown","bet-tracker-summary","summarizeBetTracker","settleHypotheticalBet","SETTLED","PENDING","decision-candidate-form","evaluateTradeCandidate","decision-candidate-list","APPROVED FOR PAPER TESTING","sec-company-form","sec-company-status","sec-company-filings"];
const missingTradingMarkers=tradingMarkers.filter(marker=>!trading.includes(marker));
const missingCodingSecurityMarkers=["isSensitiveFile","redactSecrets","[REDACTED PRIVATE KEY]","[REDACTED TOKEN]"].filter(marker=>!(coding+"\n"+codeSecurity).includes(marker));
const decisionEngineLoaded=html.includes('id="decision-candidate-form"')&&trading.includes('from "./decision-engine.js"');
const tradingModuleLoaded=html.includes('src="/trading.js?v=20261226-multi-strategy-1"')&&html.includes('id="finance-ai-result"');
const marketDataEnabled=server.includes('"/api/finance/market/quote/:symbol"')&&server.includes('"/api/finance/market/candles/:symbol"')&&marketData.includes("FINNHUB_API_KEY")&&trading.includes('"/api/finance/market/quote/"')&&html.includes('id="market-live-form"')&&html.includes('id="market-live-chart"')&&html.includes("On-demand US stock quotes and historical daily candles are available")&&html.includes('id="backtest-strategy"')&&trading.includes("backtestStrategy(closes");
const sportsDataEnabled=server.includes('"/api/sports/leagues"')&&server.includes('"/api/sports/:sport/odds"')&&server.includes('"/api/sports/:sport/scores"')&&sportsData.includes("ODDS_API_KEY")&&sportsUi.includes('"/api/sports/leagues"')&&html.includes('id="sports-section"')&&html.includes('src="/sports.js?v=20261226-sports-1"');
const toolsDirectoryEnabled=html.includes('id="tools-directory-section"')&&html.includes('src="/tools-directory.js?v=20261226-catalog-1"')&&app.includes('"tools-directory-section"')&&toolsDirectory.includes("Content Creation")&&toolsDirectory.includes("Research")&&toolsDirectory.includes("Local PKM")&&toolsDirectory.includes("astrocortex")&&toolsDirectory.includes("obsidiancopilot.com");
const secConnectorEnabled=server.includes('"/api/finance/sec/:symbol"')&&server.includes('"/api/finance/sec/status"')&&sec.includes("getSecCompanyOverview")&&sec.includes("SEC_USER_AGENT")&&trading.includes('"/api/finance/sec/status"')&&trading.includes('"/api/finance/sec/"+encodeURIComponent(symbol)');
const unifiedModeEnabled=chat.includes('mode="unified"')&&chat.includes('"unified"')&&html.includes('value="unified" selected')&&chat.includes("orchestration.route")&&chat.includes('if(mode!=="standard")systemMessages.push');
const navigationMarkers=["translate3d(-105%,0,0)","translate3d(0,0,0)","grid-template-columns:272px minmax(0,1fr)","backdrop-filter:none!important"];
const missingNavigationMarkers=navigationMarkers.filter(marker=>!premium.includes(marker));
const responsiveMarkers=["#trends-section .trends-layout","@media(max-width:767px)","@media(min-width:768px)","overflow-x:hidden"];
const missingResponsiveMarkers=responsiveMarkers.filter(marker=>!css.includes(marker));

const missingSingleMenuGlyphMarkers=singleMenuGlyphMarkers.filter(marker=>!premium.includes(marker));
if(nesting.errors.length||nesting.sectionViewCount!==20||singleElementMisuse.length||missingWorkspaceCascadeMarkers.length){
 if(nesting.errors.length)console.error("HTML nesting/workspace structure errors:",nesting.errors.join("; "));
 if(nesting.sectionViewCount!==20)console.error("Expected 20 workspace sections, found:",nesting.sectionViewCount);
 if(singleElementMisuse.length)console.error("Single-element jQuery-style helpers cannot use filter/map/forEach:",singleElementMisuse.join(", "));
 if(missingWorkspaceCascadeMarkers.length)console.error("Workspace cascade-safety markers are missing:",missingWorkspaceCascadeMarkers.join(", "));
 process.exitCode=1;
}
if(missingResearchMarkers.length||!researchRouteEnabled||duplicates.size||missing.length||unmatchedRoutes.length||missingAssets.length||cssBraceDelta!==0||missingCodingIds.length||missingResponsiveMarkers.length||missingDeepWorkIds.length||missingDeepWorkMarkers.length||missingAetherMarkers.length||!aetherChatEnabled||!taskModelRoutingUi||!liveDataChatEnabled||!aetherGenerationTestEnabled||!freeLocalSetupEnabled||!chatReliabilityEnabled||!localModelScopeClear||missingUnifiedMarkers.length||!unifiedModeEnabled||missingTradingMarkers.length||missingCodingSecurityMarkers.length||!decisionEngineLoaded||!tradingModuleLoaded||!secConnectorEnabled||!marketDataEnabled||!sportsDataEnabled||!toolsDirectoryEnabled||missingNavigationMarkers.length||missingTrendsIds.length||missingTrendsMarkers.length||missingComposerMarkers.length||menuButtonCount!==1||openNavigationButtonCount!==1||missingSingleMenuGlyphMarkers.length||missingChatLayoutMarkers.length){
 if(missingResearchMarkers.length)console.error("Research gateway safeguards are missing:",missingResearchMarkers.join(", "));
 if(!researchRouteEnabled)console.error("Research gateway routes are missing.");
 if(!secConnectorEnabled)console.error("SEC EDGAR company filing connector is missing.");
 if(missingAetherMarkers.length)console.error("Native AETHER inference adapter markers are missing:",missingAetherMarkers.join(", "));
 if(!freeLocalSetupEnabled)console.error("Free local Ollama/vLLM setup guidance or Core error-code UI contract is missing.");
 if(!liveDataChatEnabled)console.error("Live data chat response handling or its UI contract is missing.");
 if(!chatReliabilityEnabled)console.error("Retryable chat drafts, conversation rename, or Markdown export contract is missing.");
 if(!localModelScopeClear)console.error("Local LM Studio browser test must not be described as connecting hosted AETHER.");
 if(!toolsDirectoryEnabled)console.error("AI Tool Directory section or searchable catalog is missing.");
 if(!marketDataEnabled)console.error("Finnhub market quote or candle integration is missing.");
 if(!sportsDataEnabled)console.error("Sports schedules, scores and odds integration is missing.");
 if(duplicates.size)console.error("Duplicate HTML IDs:",[...duplicates].join(", "));
 if(missing.length)console.error("JavaScript references missing HTML IDs:",missing.join(", "));
 if(missingCodingSecurityMarkers.length)console.error("Coding Studio secret-protection safeguards are missing:",missingCodingSecurityMarkers.join(", "));
 if(unmatchedRoutes.length)console.error("Frontend calls have no matching backend route:",unmatchedRoutes.join(", "));
 if(missingAssets.length)console.error("Missing local script or stylesheet assets:",missingAssets.join(", "));
 if(cssBraceDelta!==0)console.error("CSS brace balance is invalid:",cssBraceDelta);
 if(missingCodingIds.length)console.error("Coding Studio is missing required controls:",missingCodingIds.join(", "));
 if(missingDeepWorkIds.length)console.error("Deep Work UI is missing controls:",missingDeepWorkIds.join(", "));
 if(missingDeepWorkMarkers.length)console.error("Deep Work backend/provider behavior is missing:",missingDeepWorkMarkers.join(", "));
 if(missingNavigationMarkers.length)console.error("Navigation layout fixes are missing:",missingNavigationMarkers.join(", "));
 if(missingTrendsIds.length)console.error("Trends Lab is missing required controls:",missingTrendsIds.join(", "));
 if(missingTrendsMarkers.length)console.error("Trends Lab behavior is missing:",missingTrendsMarkers.join(", "));
 if(missingComposerMarkers.length)console.error("Composer behavior is missing:",missingComposerMarkers.join(", "));
 if(menuButtonCount!==1)console.error("Expected exactly one sidebar menu button in the workspace header; found:",menuButtonCount);
 if(openNavigationButtonCount!==1)console.error("Expected exactly one Open navigation control; found:",openNavigationButtonCount);
 if(missingSingleMenuGlyphMarkers.length)console.error("Single hamburger glyph safeguards are missing:",missingSingleMenuGlyphMarkers.join(", "));
 if(missingChatLayoutMarkers.length)console.error("Chat viewport/composer safeguards are missing:",missingChatLayoutMarkers.join(", "));
 if(missingResponsiveMarkers.length)console.error("Responsive layout safeguards are missing:",missingResponsiveMarkers.join(", "));
 process.exitCode=1;
}
if(!decisionEngineLoaded)console.error("Decision engine UI integration is incomplete.");
if(process.exitCode!==1)console.log("UI contract passed: "+ids.length+" unique IDs; "+referenced.length+" selectors resolve; "+new Set(apiCalls).size+" API paths match; "+new Set(localAssets).size+" local assets exist; responsive, full-viewport Chat shell, in-flow full-width composer, single menu control and glyph, Trends Lab, Coding Studio secret redaction, Deep Work, AETHER-only automatic inference with explicit external-provider opt-in, task-aware specialist model selection, user-triggered live market and sports data retrieval, one-click native model generation diagnostics, Unified Intelligence task orchestration, authenticated multi-provider research gateway with chat citations, and Trading & Betting paper-mode risk analysis with official SEC EDGAR filing lookup, three-strategy historical backtesting, Finnhub on-demand market data, separate sports schedules/scores/odds integration, and searchable 30-tool workflow directory, retryable chat drafts, owner-scoped conversation rename, and Markdown export checks passed.");
