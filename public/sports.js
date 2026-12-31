const $=selector=>document.querySelector(selector);
const node=(tag,className,text)=>{const item=document.createElement(tag);if(className)item.className=className;if(text!==undefined)item.textContent=text;return item;};
let loaded=false;
function setStatus(message,error=false){const target=$("#sports-status");if(!target)return;target.textContent=message;target.classList.toggle("error",Boolean(error));}
async function loadSports(){
 if(loaded||!window.aetherApi)return;
 loaded=true;
 try{
  const status=await window.aetherApi("/api/sports/status");
  if(!status.configured){setStatus("Sports connector is ready but not activated. Add ODDS_API_KEY to the AETHER server environment; the key stays server-side.");return;}
  setStatus("Loading available sports and leagues…");
  const result=await window.aetherApi("/api/sports/leagues");
  const select=$("#sports-league");if(!select)return;
  select.replaceChildren();
  const sports=result.sports.filter(sport=>sport.active&&!sport.hasOutrights);
  for(const sport of sports){const option=document.createElement("option");option.value=sport.key;option.textContent=(sport.group?sport.group+" · ":"")+sport.title;select.append(option);}
  setStatus(sports.length+" active sports/leagues loaded. Choose a league and request scores plus odds.");
 }catch(error){setStatus(error.message||"Could not load sports catalog.",true);}
}
function renderOdds(data){
 const root=$("#sports-odds-results");if(!root)return;root.replaceChildren();
 if(!data.events.length){root.append(node("p","muted","No events with available bookmaker odds were returned for this sport and region."));return;}
 for(const event of data.events){
  const card=node("article","sports-event");
  const title=node("strong","",event.awayTeam+" @ "+event.homeTeam);
  const time=node("small","muted",event.commenceTime?new Date(event.commenceTime).toLocaleString():"Start time unavailable");
  card.append(title,time);
  if(!event.bookmakers.length)card.append(node("p","muted","No bookmaker prices returned."));
  for(const book of event.bookmakers){
   const bookTitle=node("h4","",book.title);
   card.append(bookTitle);
   for(const market of book.markets){
    const marketTitle=node("small","muted",market.key+" · updated "+(market.lastUpdate?new Date(market.lastUpdate).toLocaleString():"time unavailable"));
    const outcomes=node("div","sports-outcomes");
    for(const outcome of market.outcomes){
     const label=outcome.point===null?outcome.name:outcome.name+" ("+outcome.point+")";
     outcomes.append(node("span","sports-outcome",label+": "+outcome.price));
    }
    card.append(marketTitle,outcomes);
   }
  }
  root.append(card);
 }
}
function renderScores(data){
 const root=$("#sports-score-results");if(!root)return;root.replaceChildren();
 if(!data.events.length){root.append(node("p","muted","No upcoming, live or recently completed scores were returned for this league."));return;}
 for(const event of data.events){
  const card=node("article","sports-event");
  const scoreMap=new Map(event.scores.map(score=>[score.name,score.score]));
  const hasScores=event.scores.length>0;
  const state=event.completed?"Completed":hasScores?"Live / in progress":"Upcoming";
  const line=hasScores?scoreMap.get(event.awayTeam)+" — "+scoreMap.get(event.homeTeam):"—";
  card.append(node("strong","",event.awayTeam+" @ "+event.homeTeam),node("b","sports-score",line),node("small","muted",state+" · "+(event.lastUpdate?"Updated "+new Date(event.lastUpdate).toLocaleString():new Date(event.commenceTime).toLocaleString())));
  root.append(card);
 }
}
$("#sports-form")?.addEventListener("submit",async event=>{
 event.preventDefault();
 const button=event.currentTarget.querySelector('button[type="submit"]');
 const sport=$("#sports-league").value,region=$("#sports-region").value,market=$("#sports-market").value,format=$("#sports-format").value,days=$("#sports-days").value;
 if(!sport){setStatus("Choose a sport or league first.",true);return;}
 button.disabled=true;setStatus("Retrieving bookmaker odds and event scores…");
 const base="/api/sports/"+encodeURIComponent(sport);
 try{
  const [oddsResult,scoresResult]=await Promise.allSettled([
   window.aetherApi(base+"/odds?region="+encodeURIComponent(region)+"&market="+encodeURIComponent(market)+"&format="+encodeURIComponent(format)),
   window.aetherApi(base+"/scores?daysFrom="+encodeURIComponent(days))
  ]);
  let notes=[];
  if(oddsResult.status==="fulfilled"){renderOdds(oddsResult.value);const q=oddsResult.value.quota;notes.push("Odds loaded; provider credits remaining: "+(q?.remaining??"not reported")+".");}
  else{renderOdds({events:[]});notes.push("Odds: "+(oddsResult.reason?.message||"unavailable"));}
  if(scoresResult.status==="fulfilled"){renderScores(scoresResult.value);notes.push("Scores loaded.");}
  else{renderScores({events:[]});notes.push("Scores: "+(scoresResult.reason?.message||"unavailable for this league/plan"));}
  setStatus(notes.join(" ")+" Results are informational only; no bets are placed.",oddsResult.status==="rejected"&&scoresResult.status==="rejected");
 }catch(error){setStatus(error.message||"Sports lookup failed.",true);}
 finally{button.disabled=false;}
});
function ensureSports(){if(window.aetherApi)void loadSports();}
window.addEventListener("aether:workspace-ready",()=>{if(!$("#sports-section")?.classList.contains("hidden"))ensureSports();});
window.addEventListener("aether:section-activated",event=>{if(event.detail?.sectionId==="sports-section")ensureSports();});
window.addEventListener("aether:workspace-hidden",()=>{loaded=false;});
// Cloud sports data is requested on first use, after authentication.
