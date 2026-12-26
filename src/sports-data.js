const BASE="https://api.the-odds-api.com/v4";
const TIMEOUT_MS=12000;
const MAX_BODY=5_000_000;
let sportsCache=null,sportsExpires=0;
const oddsCache=new Map(),scoresCache=new Map();
function apiKey(){
 const key=typeof process.env.ODDS_API_KEY==="string"?process.env.ODDS_API_KEY.trim():"";
 if(!key)throw Object.assign(new Error("Sports data is not configured. Add ODDS_API_KEY to the AETHER server environment."),{status:503});
 return key;
}
function sportKey(value){
 const key=typeof value==="string"?value.trim():"";
 if(!/^[a-z0-9_]{1,80}$/.test(key))throw Object.assign(new Error("Choose a valid sport or league from the provider list."),{status:400});
 return key;
}
async function getJson(url,key){
 const response=await fetch(url,{headers:{Accept:"application/json","x-api-key":key},signal:AbortSignal.timeout(TIMEOUT_MS),redirect:"error"});
 if(!response.ok)throw Object.assign(new Error(response.status===401?"Sports provider rejected the API key.":response.status===429?"Sports provider rate limit reached. Check your plan quota.":response.status===422?"The selected sport, market or region is not supported by the provider.":"Sports provider returned HTTP "+response.status+"."),{status:response.status===429?503:response.status===401?503:502});
 const length=Number(response.headers.get("content-length")||0);
 if(length>MAX_BODY)throw new Error("Sports data response exceeded the size limit.");
 const body=await response.text();if(body.length>MAX_BODY)throw new Error("Sports data response exceeded the size limit.");
 try{return {data:JSON.parse(body),quota:{remaining:response.headers.get("x-requests-remaining"),used:response.headers.get("x-requests-used"),last:response.headers.get("x-requests-last")}};}catch{throw new Error("Sports provider returned invalid JSON.");}
}
export function sportsDataStatus(){
 return {provider:"The Odds API",configured:Boolean(process.env.ODDS_API_KEY?.trim()),data:"sport/league catalog, event schedules, selected live/recent scores and bookmaker odds",streaming:false,oddsRegionIsNotUserLocation:true};
}
export async function listSports(){
 const key=apiKey();if(sportsCache&&sportsExpires>Date.now())return {sports:sportsCache,cache:"hit"};
 const {data}=await getJson(new URL(BASE+"/sports"),key);
 if(!Array.isArray(data))throw new Error("Sports provider returned an invalid sports catalog.");
 const sports=data.filter(item=>item&&typeof item.key==="string"&&/^[a-z0-9_]{1,80}$/.test(item.key)&&typeof item.title==="string").slice(0,250).map(item=>({key:item.key,title:item.title,group:typeof item.group==="string"?item.group:"",description:typeof item.description==="string"?item.description:"",active:Boolean(item.active),hasOutrights:Boolean(item.has_outrights)}));
 sportsCache=sports;sportsExpires=Date.now()+6*60*60*1000;
 return {sports,cache:"miss"};
}
export async function getSportsOdds(input,{region="us",market="h2h",format="decimal"}={}){
 const sport=sportKey(input);
 if(!["us","us2","uk","eu","au"].includes(region))throw Object.assign(new Error("Choose a supported bookmaker data region."),{status:400});
 if(!["h2h","spreads","totals"].includes(market))throw Object.assign(new Error("Choose h2h, spreads or totals."),{status:400});
 if(!["decimal","american"].includes(format))throw Object.assign(new Error("Choose decimal or American odds."),{status:400});
 const key=apiKey(),cacheKey=[sport,region,market,format].join(":");
 const cached=oddsCache.get(cacheKey);if(cached&&cached.expires>Date.now())return {...cached.value,cache:"hit"};
 const url=new URL(BASE+"/sports/"+encodeURIComponent(sport)+"/odds");
 url.searchParams.set("regions",region);url.searchParams.set("markets",market);url.searchParams.set("oddsFormat",format);url.searchParams.set("dateFormat","iso");
 const {data,quota}=await getJson(url,key);
 if(!Array.isArray(data))throw new Error("Sports provider returned invalid odds data.");
 const events=data.slice(0,100).filter(event=>event&&typeof event.id==="string"&&typeof event.home_team==="string"&&typeof event.away_team==="string").map(event=>({
  id:event.id,sportKey:sport,sportTitle:typeof event.sport_title==="string"?event.sport_title:sport,
  commenceTime:typeof event.commence_time==="string"?event.commence_time:null,homeTeam:event.home_team,awayTeam:event.away_team,
  bookmakers:(Array.isArray(event.bookmakers)?event.bookmakers:[]).slice(0,20).map(book=>({key:String(book.key||""),title:String(book.title||book.key||""),markets:(Array.isArray(book.markets)?book.markets:[]).map(m=>({key:String(m.key||""),lastUpdate:typeof m.last_update==="string"?m.last_update:null,outcomes:(Array.isArray(m.outcomes)?m.outcomes:[]).slice(0,30).filter(o=>typeof o.name==="string"&&Number.isFinite(o.price)).map(o=>({name:o.name,price:o.price,point:Number.isFinite(o.point)?o.point:null}))}))}))
 }));
 const result={sportKey:sport,region,market,oddsFormat:format,events,provider:"The Odds API",retrievedAt:new Date().toISOString(),quota};
 oddsCache.set(cacheKey,{value:result,expires:Date.now()+60*1000});if(oddsCache.size>150)oddsCache.delete(oddsCache.keys().next().value);
 return {...result,cache:"miss"};
}
export async function getSportsScores(input,daysFrom=1){
 const sport=sportKey(input);
 if(!Number.isInteger(daysFrom)||daysFrom<0||daysFrom>3)throw Object.assign(new Error("daysFrom must be an integer from 0 to 3."),{status:400});
 const key=apiKey(),cacheKey=sport+":"+daysFrom,cached=scoresCache.get(cacheKey);
 if(cached&&cached.expires>Date.now())return {...cached.value,cache:"hit"};
 const url=new URL(BASE+"/sports/"+encodeURIComponent(sport)+"/scores");if(daysFrom)url.searchParams.set("daysFrom",String(daysFrom));url.searchParams.set("dateFormat","iso");
 const {data,quota}=await getJson(url,key);
 if(!Array.isArray(data))throw new Error("Sports provider returned invalid score data.");
 const events=data.slice(0,100).filter(event=>event&&typeof event.id==="string"&&typeof event.home_team==="string"&&typeof event.away_team==="string").map(event=>({
  id:event.id,sportKey:sport,sportTitle:typeof event.sport_title==="string"?event.sport_title:sport,
  commenceTime:typeof event.commence_time==="string"?event.commence_time:null,homeTeam:event.home_team,awayTeam:event.away_team,
  completed:Boolean(event.completed),scores:Array.isArray(event.scores)?event.scores.slice(0,4).filter(score=>score&&typeof score.name==="string").map(score=>({name:score.name,score:String(score.score??"")})):[],lastUpdate:typeof event.last_update==="string"?event.last_update:null
 }));
 const result={sportKey:sport,daysFrom,events,provider:"The Odds API",retrievedAt:new Date().toISOString(),quota};
 scoresCache.set(cacheKey,{value:result,expires:Date.now()+30*1000});if(scoresCache.size>150)scoresCache.delete(scoresCache.keys().next().value);
 return {...result,cache:"miss"};
}
