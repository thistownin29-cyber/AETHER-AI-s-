const lanes=[
 {id:"coding",label:"Engineering",match:/\b(code|coding|program|programming|script|scripting|shell|bash|powershell|typescript|rust|golang|debug|bug|error|api|backend|frontend|javascript|python|html|css|sql|deploy|github|repo|website|app)\b/i,rule:"ENGINEERING LANE: inspect the stated environment and constraints; prioritize working, secure, maintainable implementation. Preserve existing behavior, validate inputs, handle errors, and distinguish code written from code executed or tested. When source files are supplied, use them as the source of truth."},
 {id:"sports",label:"Sports analytics",match:/\b(sports?|football|soccer|basketball|nba|nfl|mlb|nhl|tennis|baseball|hockey|mma|ufc|matchup|fixture|standings|player stats|team stats|injur(y|ies)|lineup|score|game odds)\b/i,rule:"SPORTS ANALYTICS LANE: analyze the supplied matchup, player/team statistics, sample sizes, schedule context, and uncertainty. Clearly distinguish current verified lineups, injuries, schedules, scores, and odds from stale or user-supplied data. Never invent live sports information, imply certainty, or promise betting outcomes. If current data access is unavailable, ask for the data or state that live verification is unavailable. No wagers or money movement may be executed."},
 {id:"research",label:"Research",match:/\b(research|latest|current|today|source|citation|compare|investigate|verify|fact.check|evidence|statistics|news)\b/i,rule:"RESEARCH LANE: separate verified facts from interpretation, identify freshness requirements, cite trustworthy sources when research tools are available, and explicitly say when live verification is unavailable. Never invent citations or claim browsing that did not occur."},
 {id:"quant",label:"Markets & probability",match:/\b(trad(?:e|es|er|ing)|invest(?:ing|ment)|stocks?|shares|options?|forex|crypto|bitcoin|portfolio|backtest|markets?|bets?|betting|odds|bankroll|probability|expected value|position siz(?:e|ing)|stop.loss|risk.reward)\b/i,rule:"MARKETS & PROBABILITY LANE: treat market and betting analysis as uncertain, data-dependent and potentially loss-making. Show formulas, assumptions, fees/slippage limitations, base rates and downside scenarios. Distinguish user-supplied prices/odds from verified live data. Never fabricate quotes, odds, backtests or performance. Do not promise returns or present model output as a guaranteed signal. Keep all orders, wagers and money movement disabled unless a separately implemented integration has explicit user consent, risk controls and per-action confirmation."},
 {id:"creative",label:"Creative",match:/\b(write|story|script|poem|design|brand|logo|creative|image|video|music|concept|brainstorm|name)\b/i,rule:"CREATIVE LANE: produce a polished, coherent deliverable that follows the requested audience, format, tone, and constraints. Favor original work and make practical creative decisions instead of returning generic suggestions."},
 {id:"planning",label:"Execution planning",match:/\b(plan|schedule|roadmap|organize|workflow|automate|project|launch|strategy|steps|task|build)\b/i,rule:"EXECUTION LANE: convert the goal into ordered, dependency-aware steps; identify risks, approvals, and measurable completion criteria. Never perform external or irreversible actions without explicit authorization."},
 {id:"analysis",label:"Analysis",match:/\b(analy[sz]e|calculate|math|data|spreadsheet|evaluate|decision|pros|cons|optimi[sz]e|diagnos)\b/i,rule:"ANALYSIS LANE: reason carefully, check calculations and assumptions, compare alternatives against the user's goal, and present a clear conclusion with uncertainty and limitations."}
];
export function routeAetherTask(message=""){
 const text=String(message).slice(0,12000);
 const matches=lanes.filter(lane=>lane.match.test(text));
 const primary=matches[0]||{id:"general",label:"General intelligence",rule:"GENERAL LANE: understand the user's intended outcome, choose the most useful approach, and deliver a complete, practical answer."};
 const secondary=matches.slice(1,3).map(lane=>lane.id);
 return {lane:primary.id,label:primary.label,secondary,rule:primary.rule};
}
export function buildAetherOrchestrationMessage(message){
 const route=routeAetherTask(message);
 const specialists=route.secondary.length?"; coordinate relevant supporting lanes: "+route.secondary.join(", "):"";
 return {
  route,
  message:{
   role:"system",
   content:"AETHER UNIFIED INTELLIGENCE ROUTER. You are one coherent assistant, not a menu of disconnected bots. Apply the "+route.label+" capability lane"+specialists+". "+route.rule+" Across every task, use available context and tools when present, ask only for essential missing information, protect user data, and never claim an action or capability that was not actually performed. If a request spans multiple domains, integrate them into one consistent answer rather than handing the user between assistants."
  }
 };
}
