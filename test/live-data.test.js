import test from "node:test";
import assert from "node:assert/strict";
import {retrieveLiveChatData} from "../src/live-data.js";

function response(payload){
 return new Response(JSON.stringify(payload),{status:200,headers:{"Content-Type":"application/json"}});
}
test("retrieves explicit stock quotes and sports odds/scores with provenance",async t=>{
 const oldFetch=global.fetch,oldFinnhub=process.env.FINNHUB_API_KEY,oldOdds=process.env.ODDS_API_KEY;
 t.after(()=>{
  global.fetch=oldFetch;
  if(oldFinnhub===undefined)delete process.env.FINNHUB_API_KEY;else process.env.FINNHUB_API_KEY=oldFinnhub;
  if(oldOdds===undefined)delete process.env.ODDS_API_KEY;else process.env.ODDS_API_KEY=oldOdds;
 });
 process.env.FINNHUB_API_KEY="test-finnhub-key";
 process.env.ODDS_API_KEY="test-odds-key";
 global.fetch=async input=>{
  const url=new URL(input);
  if(url.pathname.endsWith("/quote"))return response({c:250,pc:240,d:10,dp:4.17,h:251,l:239,o:240});
  if(url.pathname.endsWith("/odds"))return response([{
   id:"event-1",home_team:"Boston Celtics",away_team:"New York Knicks",commence_time:"2026-12-27T01:00:00Z",
   bookmakers:[{key:"book-a",title:"Book A",markets:[{key:"h2h",outcomes:[{name:"Boston Celtics",price:1.8},{name:"New York Knicks",price:2.1}]}]}]
  }]);
  if(url.pathname.endsWith("/scores"))return response([{
   id:"event-2",home_team:"Boston Celtics",away_team:"New York Knicks",commence_time:"2026-12-27T01:00:00Z",
   completed:true,scores:[{name:"Boston Celtics",score:"105"},{name:"New York Knicks",score:"99"}],last_update:"2026-12-27T01:05:00Z"
  }]);
  throw new Error("Unexpected URL: "+url.pathname);
 };
 const result=await retrieveLiveChatData("What is the current price of $TSLA, NBA moneyline odds and latest scores?");
 assert.equal(result.sources.length,3);
 assert.equal(result.failures.length,0);
 assert.match(result.context,/250/);
 assert.match(result.context,/Boston Celtics/);
 assert.match(result.context,/bookmaker region US is a data-source filter/);
});

test("does not call external data providers when the user did not request live data",async t=>{
 const oldFetch=global.fetch;
 t.after(()=>{global.fetch=oldFetch;});
 global.fetch=async()=>{throw new Error("Should not fetch");};
 const result=await retrieveLiveChatData("Explain how a stock market works and the history of basketball.");
 assert.equal(result.context,null);
 assert.deepEqual(result.sources,[]);
 assert.deepEqual(result.failures,[]);
});

test("reports unavailable providers instead of inventing quotes or odds",async t=>{
 const oldFinnhub=process.env.FINNHUB_API_KEY,oldOdds=process.env.ODDS_API_KEY;
 t.after(()=>{
  if(oldFinnhub===undefined)delete process.env.FINNHUB_API_KEY;else process.env.FINNHUB_API_KEY=oldFinnhub;
  if(oldOdds===undefined)delete process.env.ODDS_API_KEY;else process.env.ODDS_API_KEY=oldOdds;
 });
 delete process.env.FINNHUB_API_KEY;
 delete process.env.ODDS_API_KEY;
 const result=await retrieveLiveChatData("Show the current price of $MSFT and NBA odds.");
 assert.equal(result.sources.length,0);
 assert.equal(result.failures.length,2);
 assert.match(result.context,/Do not invent or estimate a live price/);
 assert.match(result.context,/Do not invent odds/);
});

test("asks for missing ticker and league instead of making up live data",async()=>{
 const result=await retrieveLiveChatData("What is the current stock price and latest scores?");
 assert.match(result.context,/Ask which ticker they mean/);
 assert.match(result.context,/Ask which sport or league they mean/);
 assert.equal(result.sources.length,0);
});

test("does not add a market ticker prompt to sports or news requests",async t=>{
 const oldFinnhub=process.env.FINNHUB_API_KEY,oldOdds=process.env.ODDS_API_KEY;
 t.after(()=>{
  if(oldFinnhub===undefined)delete process.env.FINNHUB_API_KEY;else process.env.FINNHUB_API_KEY=oldFinnhub;
  if(oldOdds===undefined)delete process.env.ODDS_API_KEY;else process.env.ODDS_API_KEY=oldOdds;
 });
 delete process.env.FINNHUB_API_KEY;
 delete process.env.ODDS_API_KEY;
 t.mock.method(globalThis,"fetch",async()=>{throw new Error("Unexpected external request");});
 const sports=await retrieveLiveChatData("What are the latest NBA scores?");
 assert.doesNotMatch(sports.context||"",/ticker/i);
 assert.match(sports.context||"",/Do not invent odds/);
 const news=await retrieveLiveChatData("Show the latest news about AI");
 assert.equal(news.context,null);
 assert.deepEqual(news.failures,[]);
});
