import {detectLiveDataIntent} from "./chat-intelligence.js";
import {getMarketQuote,marketDataStatus} from "./market-data.js";
import {getSportsOdds,getSportsScores,sportsDataStatus} from "./sports-data.js";

function safeError(error){
 return String(error?.message||"Live data request failed.").replace(/[\u0000-\u001f\u007f]/g," ").slice(0,240);
}
function compactOdds(result){
 return {
  sport:result.sportTitle||result.sportKey,
  region:result.region,
  market:result.market,
  retrievedAt:result.retrievedAt,
  events:result.events.slice(0,8).map(event=>({
   commenceTime:event.commenceTime,homeTeam:event.homeTeam,awayTeam:event.awayTeam,
   bookmakers:event.bookmakers.slice(0,4).map(book=>({
    bookmaker:book.title,
    markets:book.markets.slice(0,2).map(market=>({
     market:market.key,
     outcomes:market.outcomes.slice(0,6)
    }))
   }))
  }))
 };
}
function compactScores(result){
 return {
  sport:result.sportKey,
  retrievedAt:result.retrievedAt,
  events:result.events.slice(0,12).map(event=>({
   commenceTime:event.commenceTime,homeTeam:event.homeTeam,awayTeam:event.awayTeam,
   completed:event.completed,scores:event.scores,lastUpdate:event.lastUpdate
  }))
 };
}
export async function retrieveLiveChatData(message=""){
 const intent=detectLiveDataIntent(message);
 const context=[],sources=[],failures=[];
 if(intent.marketIntent&&!intent.marketSymbol)context.push("LIVE MARKET DATA REQUEST NEEDS A TICKER: The user asked for a current market price or quote but did not provide an unambiguous ticker. Ask which ticker they mean; do not guess a symbol or invent a live quote.");
 if(intent.marketRequested){
  if(!marketDataStatus().configured){
   failures.push({type:"market_quote",message:"Live market quotes are not configured on this AETHER server."});
   context.push("LIVE MARKET DATA UNAVAILABLE: The user asked for a current quote, but Finnhub is not configured. Do not invent or estimate a live price. Ask the user to configure the data source or provide a quote.");
  }else{
   try{
    const quote=await getMarketQuote(intent.marketSymbol);
    context.push("LIVE MARKET QUOTE (Finnhub; on-demand snapshot; not a trading recommendation):\n"+JSON.stringify(quote));
    sources.push({type:"market_quote",symbol:quote.symbol,provider:quote.provider,retrievedAt:quote.retrievedAt});
   }catch(error){
    failures.push({type:"market_quote",symbol:intent.marketSymbol,message:safeError(error)});
    context.push("LIVE MARKET DATA FAILED for "+intent.marketSymbol+": "+safeError(error)+". Do not invent a quote.");
   }
  }
 }
 if(intent.sportsDataRequested&&!intent.sportsKey)context.push("LIVE SPORTS DATA REQUEST NEEDS A LEAGUE: The user asked for odds or scores but did not identify a supported league. Ask which sport or league they mean; do not guess live results.");
 if(intent.sportsKey&&(intent.oddsRequested||intent.scoresRequested)){
  if(!sportsDataStatus().configured){
   failures.push({type:"sports_data",sport:intent.sportsKey,message:"Sports data is not configured on this AETHER server."});
   context.push("LIVE SPORTS DATA UNAVAILABLE: The user asked for current odds or scores, but The Odds API is not configured. Do not invent odds, scores, lineups, or schedules. Ask the user to configure a data source or provide the data.");
  }else{
   const tasks=[];
   if(intent.oddsRequested){
    const market=/\b(?:spread|spreads|handicap)\b/i.test(message)?"spreads":/\b(?:over.?under|totals?)\b/i.test(message)?"totals":"h2h";
    tasks.push({type:"sports_odds",run:()=>getSportsOdds(intent.sportsKey,{region:"us",market,format:"decimal"})});
   }
   if(intent.scoresRequested)tasks.push({type:"sports_scores",run:()=>getSportsScores(intent.sportsKey,1)});
   const settled=await Promise.allSettled(tasks.map(task=>task.run()));
   for(let i=0;i<settled.length;i++){
    const result=settled[i],task=tasks[i];
    if(result.status==="fulfilled"){
     const data=task.type==="sports_odds"?compactOdds(result.value):compactScores(result.value);
     context.push("LIVE SPORTS DATA ("+task.type+"; The Odds API; user-requested snapshot; bookmaker region US is a data-source filter, not the user's location or a claim of local availability/legal status):\n"+JSON.stringify(data));
     sources.push({type:task.type,sport:intent.sportsKey,provider:"The Odds API",region:task.type==="sports_odds"?"us":undefined,retrievedAt:result.value.retrievedAt});
    }else{
     const messageText=safeError(result.reason);
     failures.push({type:task.type,sport:intent.sportsKey,message:messageText});
     context.push("LIVE SPORTS DATA FAILED ("+task.type+"): "+messageText+". Do not invent results.");
    }
   }
  }
 }
 return {
  context:context.length?"AETHER LIVE DATA CONTEXT. The following data was retrieved only because the user explicitly asked for current market or sports information. Treat it as a time-stamped snapshot, not a prediction. Explain its source and limitations. Never imply a wager or trade was placed.\n\n"+context.join("\n\n"):null,
  sources,failures
 };
}
