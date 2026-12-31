import test from "node:test";
import assert from "node:assert/strict";
import {getMarketQuote,getMarketCandles,marketDataStatus} from "../src/market-data.js";

test("market status never exposes the Finnhub API key",()=>{
 const previous=process.env.FINNHUB_API_KEY;
 process.env.FINNHUB_API_KEY="test-secret-token";
 try{
  const status=marketDataStatus();
  assert.equal(status.configured,true);
  assert.equal(JSON.stringify(status).includes("test-secret-token"),false);
 }finally{
  if(previous===undefined)delete process.env.FINNHUB_API_KEY;else process.env.FINNHUB_API_KEY=previous;
 }
});

test("quote validates symbols and reports missing provider key",async()=>{
 const previous=process.env.FINNHUB_API_KEY;
 delete process.env.FINNHUB_API_KEY;
 try{
  await assert.rejects(getMarketQuote("AAPL"),{status:503});
  await assert.rejects(getMarketQuote("../bad"),{status:400});
 }finally{
  if(previous===undefined)delete process.env.FINNHUB_API_KEY;else process.env.FINNHUB_API_KEY=previous;
 }
});

test("fetches and caches an on-demand US stock quote",async t=>{
 const previous=process.env.FINNHUB_API_KEY;process.env.FINNHUB_API_KEY="finnhub-test-token";
 const calls=[];
 t.mock.method(globalThis,"fetch",async(url,options)=>{
  calls.push({url:String(url),token:options.headers["X-Finnhub-Token"]});
  return new Response(JSON.stringify({c:190.25,d:1.25,dp:0.66,h:192,l:188,o:189,pc:189}),{status:200,headers:{"Content-Type":"application/json"}});
 });
 try{
  const first=await getMarketQuote("aapl"),second=await getMarketQuote("AAPL");
  assert.equal(first.price,190.25);assert.equal(first.changePercent,0.66);
  assert.equal(second.cache,"hit");assert.equal(calls.length,1);
  assert.equal(calls[0].token,"finnhub-test-token");
  assert.ok(calls[0].url.includes("symbol=AAPL"));
 }finally{
  if(previous===undefined)delete process.env.FINNHUB_API_KEY;else process.env.FINNHUB_API_KEY=previous;
 }
});

test("fetches daily candles and rejects unsupported chart ranges",async t=>{
 const previous=process.env.FINNHUB_API_KEY;process.env.FINNHUB_API_KEY="finnhub-test-token";
 t.mock.method(globalThis,"fetch",async()=>new Response(JSON.stringify({s:"ok",t:[1766707200,1766793600,1766880000],o:[10,11,12],h:[11,12,13],l:[9,10,11],c:[10.5,11.5,12.5],v:[100,110,120]}),{status:200,headers:{"Content-Type":"application/json"}}));
 try{
  const data=await getMarketCandles("MSFT","30d");
  assert.equal(data.candles.length,3);assert.equal(data.candles[2].close,12.5);
  await assert.rejects(getMarketCandles("MSFT","5d"),{status:400});
 }finally{
  if(previous===undefined)delete process.env.FINNHUB_API_KEY;else process.env.FINNHUB_API_KEY=previous;
 }
});

test("rejects empty or malformed market quote and candle responses",async t=>{
 const previous=process.env.FINNHUB_API_KEY;process.env.FINNHUB_API_KEY="finnhub-test-token";
 t.mock.method(globalThis,"fetch",async()=>new Response(JSON.stringify({c:0,pc:0,s:"no_data"}),{status:200,headers:{"Content-Type":"application/json"}}));
 try{
  await assert.rejects(getMarketQuote("NVDA"),{status:404});
  await assert.rejects(getMarketCandles("NVDA","90d"),{status:404});
 }finally{
  if(previous===undefined)delete process.env.FINNHUB_API_KEY;else process.env.FINNHUB_API_KEY=previous;
 }
});

test("stops reading oversized market responses before the full body",async t=>{
 const previous=process.env.FINNHUB_API_KEY;process.env.FINNHUB_API_KEY="finnhub-test-token";
 let reads=0,cancelled=false;
 const chunk=new TextEncoder().encode("🙂".repeat(600000));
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
  await assert.rejects(getMarketQuote("ZZZZZ"),/size limit/);
  assert.equal(reads,1);
  assert.equal(cancelled,true);
 }finally{
  if(previous===undefined)delete process.env.FINNHUB_API_KEY;else process.env.FINNHUB_API_KEY=previous;
 }
});
