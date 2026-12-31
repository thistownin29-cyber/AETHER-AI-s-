import test from "node:test";
import assert from "node:assert/strict";
import {detectLiveDataIntent} from "../src/chat-intelligence.js";

test("detects explicit dollar-prefixed market symbols for current quotes",()=>{
 const result=detectLiveDataIntent("What is the current price of $TSLA?");
 assert.equal(result.marketRequested,true);
 assert.equal(result.marketSymbol,"TSLA");
});

test("detects uppercase ticker followed by quote intent",()=>{
 const result=detectLiveDataIntent("NVDA quote today");
 assert.equal(result.marketRequested,true);
 assert.equal(result.marketSymbol,"NVDA");
});

test("does not request market data for general finance discussion",()=>{
 const result=detectLiveDataIntent("Explain how stock market investing works.");
 assert.equal(result.marketRequested,false);
 assert.equal(result.marketSymbol,null);
});

test("detects NBA odds and scores as separate user-requested data intents",()=>{
 const odds=detectLiveDataIntent("Show NBA moneyline odds");
 const scores=detectLiveDataIntent("What are the latest NBA scores?");
 assert.equal(odds.sportsKey,"basketball_nba");
 assert.equal(odds.oddsRequested,true);
 assert.equal(odds.scoresRequested,false);
 assert.equal(scores.scoresRequested,true);
});

test("maps supported leagues to provider sport keys",()=>{
 assert.equal(detectLiveDataIntent("NFL scores").sportsKey,"americanfootball_nfl");
 assert.equal(detectLiveDataIntent("MLB odds").sportsKey,"baseball_mlb");
 assert.equal(detectLiveDataIntent("NHL scores").sportsKey,"icehockey_nhl");
 assert.equal(detectLiveDataIntent("Premier League odds").sportsKey,"soccer_epl");
 assert.equal(detectLiveDataIntent("MLS scores").sportsKey,"soccer_usa_mls");
});

test("does not request sports data without an explicit supported sport and data intent",()=>{
 assert.equal(detectLiveDataIntent("Tell me about basketball history").oddsRequested,false);
 assert.equal(detectLiveDataIntent("Show me today's sports news").sportsKey,null);
});

test("normalizes explicit lowercase dollar tickers without guessing prose",()=>{
 const result=detectLiveDataIntent("What is the current price of $tsla?");
 assert.equal(result.marketRequested,true);
 assert.equal(result.marketSymbol,"TSLA");
 assert.equal(detectLiveDataIntent("current price of tesla").marketRequested,false);
});

test("requests a ticker clarification instead of guessing a stock symbol",()=>{
 const result=detectLiveDataIntent("What is the current stock price?");
 assert.equal(result.marketIntent,true);
 assert.equal(result.marketRequested,false);
 assert.equal(result.marketSymbol,null);
});

test("requests a league clarification when sports data intent has no supported league",()=>{
 const result=detectLiveDataIntent("Show the latest scores");
 assert.equal(result.sportsDataRequested,true);
 assert.equal(result.sportsKey,null);
 assert.equal(result.marketIntent,false);
});

test("does not treat freshness alone as a market quote request",()=>{
 for(const message of ["What are the latest NBA scores?","Show the latest news about AI","What is the latest version of Node.js?"]){
  const result=detectLiveDataIntent(message);
  assert.equal(result.marketIntent,false,message);
  assert.equal(result.marketRequested,false,message);
 }
});
