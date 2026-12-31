import test from "node:test";
import assert from "node:assert/strict";
import {listSports,getSportsOdds,getSportsScores,sportsDataStatus} from "../src/sports-data.js";

test("sports provider status hides credentials and reports configuration",()=>{
 const previous=process.env.ODDS_API_KEY;process.env.ODDS_API_KEY="sports-test-secret";
 try{const status=sportsDataStatus();assert.equal(status.configured,true);assert.equal(JSON.stringify(status).includes("sports-test-secret"),false);}
 finally{if(previous===undefined)delete process.env.ODDS_API_KEY;else process.env.ODDS_API_KEY=previous;}
});

test("sports endpoints require a key and validate sport keys",async()=>{
 const previous=process.env.ODDS_API_KEY;delete process.env.ODDS_API_KEY;
 try{await assert.rejects(listSports(),{status:503});}
 finally{if(previous===undefined)delete process.env.ODDS_API_KEY;else process.env.ODDS_API_KEY=previous;}
 process.env.ODDS_API_KEY="sports-test-secret";
 try{await assert.rejects(getSportsOdds("../invalid"),{status:400});await assert.rejects(getSportsScores("not a sport"),{status:400});}
 finally{if(previous===undefined)delete process.env.ODDS_API_KEY;else process.env.ODDS_API_KEY=previous;}
});

test("lists in-season leagues using the server-side key",async t=>{
 const previous=process.env.ODDS_API_KEY;process.env.ODDS_API_KEY="sports-test-secret";
 const calls=[];
 t.mock.method(globalThis,"fetch",async(url,options)=>{calls.push({url:String(url),key:options.headers["x-api-key"]});return new Response(JSON.stringify([{key:"basketball_nba",title:"NBA",group:"Basketball",active:true,has_outrights:false},{key:"soccer_epl",title:"EPL",group:"Soccer",active:true}]),{status:200,headers:{"Content-Type":"application/json"}});});
 try{
  const first=await listSports(),second=await listSports();
  assert.equal(first.sports.length,2);assert.equal(first.sports[0].key,"basketball_nba");assert.equal(second.cache,"hit");
  assert.equal(calls.length,1);assert.equal(calls[0].key,"sports-test-secret");assert.ok(calls[0].url.endsWith("/v4/sports"));
 }finally{if(previous===undefined)delete process.env.ODDS_API_KEY;else process.env.ODDS_API_KEY=previous;}
});

test("retrieves normalized odds and event scores",async t=>{
 const previous=process.env.ODDS_API_KEY;process.env.ODDS_API_KEY="sports-test-secret";
 const calls=[];
 t.mock.method(globalThis,"fetch",async(url,options)=>{
  calls.push({url:String(url),key:options.headers["x-api-key"]});
  if(String(url).includes("/odds"))return new Response(JSON.stringify([{
   id:"event-1",sport_key:"basketball_nba",sport_title:"NBA",commence_time:"2026-12-27T01:00:00Z",home_team:"Home",away_team:"Away",
   bookmakers:[{key:"book-a",title:"Book A",markets:[{key:"h2h",last_update:"2026-12-26T22:00:00Z",outcomes:[{name:"Home",price:1.8},{name:"Away",price:2.1}]}]}]
  }]),{status:200,headers:{"Content-Type":"application/json","x-requests-remaining":"450","x-requests-used":"50"}});
  return new Response(JSON.stringify([{
   id:"event-1",sport_key:"basketball_nba",sport_title:"NBA",commence_time:"2026-12-27T01:00:00Z",completed:true,home_team:"Home",away_team:"Away",
   scores:[{name:"Home",score:"110"},{name:"Away",score:"105"}],last_update:"2026-12-27T03:00:00Z"
  }]),{status:200,headers:{"Content-Type":"application/json"}});
 });
 try{
  const odds=await getSportsOdds("basketball_nba",{region:"us",market:"h2h",format:"decimal"});
  const scores=await getSportsScores("basketball_nba",1);
  assert.equal(odds.events[0].bookmakers[0].markets[0].outcomes[1].price,2.1);
  assert.equal(odds.quota.remaining,"450");
  assert.equal(scores.events[0].scores[0].score,"110");
  assert.equal(calls.length,2);assert.ok(calls.every(call=>call.key==="sports-test-secret"));
  await assert.rejects(getSportsOdds("basketball_nba",{market:"player_props"}),{status:400});
  await assert.rejects(getSportsScores("basketball_nba",4),{status:400});
 }finally{if(previous===undefined)delete process.env.ODDS_API_KEY;else process.env.ODDS_API_KEY=previous;}
});

test("stops reading oversized sports responses before the full body",async t=>{
 const previous=process.env.ODDS_API_KEY;process.env.ODDS_API_KEY="sports-test-secret";
 let reads=0,cancelled=false;
 const chunk=new TextEncoder().encode("🙂".repeat(1300000));
 t.mock.method(globalThis,"fetch",async()=>({
  ok:true,status:200,headers:new Headers(),
  body:{getReader(){return {
   read:async()=>{reads++;return {done:false,value:chunk};},
   cancel:async()=>{cancelled=true;},
   releaseLock(){}
  };}},
  text:async()=>{throw new Error("The full response body should not be read.");}
 }));
 try{
  await assert.rejects(getSportsScores("basketball_nba",2),/size limit/);
  assert.equal(reads,1);
  assert.equal(cancelled,true);
 }finally{if(previous===undefined)delete process.env.ODDS_API_KEY;else process.env.ODDS_API_KEY=previous;}
});
