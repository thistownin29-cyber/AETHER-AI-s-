import test from "node:test";
import assert from "node:assert/strict";
import {toDecimalOdds,calculateOdds,calculatePositionRisk,calculatePnl,backtestMovingAverage,backtestStrategy,parseCloseCsv,calculateOverround,summarizePaperTrades,settleHypotheticalBet,summarizeBetTracker} from "../public/finance-math.js";

test("converts decimal and American odds",()=>{
 assert.equal(toDecimalOdds(2.5),2.5);
 assert.equal(toDecimalOdds(150,"american"),2.5);
 assert.equal(toDecimalOdds(-150,"american"),1+100/150);
});
test("calculates implied probability and expected value",()=>{
 const result=calculateOdds({odds:2,stake:10,estimatePercent:60});
 assert.equal(result.impliedProbability,0.5);
 assert.equal(result.potentialReturn,20);
 assert.equal(result.potentialProfit,10);
 assert.ok(Math.abs(result.expectedValue-2)<1e-10);
 assert.ok(Math.abs(result.probabilityEdge-0.1)<1e-12);
});
test("rejects invalid odds and stakes",()=>{
 assert.throws(()=>toDecimalOdds(1),RangeError);
 assert.throws(()=>toDecimalOdds(0,"american"),RangeError);
 assert.throws(()=>calculateOdds({odds:2,stake:20,bankroll:10}),RangeError);
 assert.throws(()=>calculateOdds({odds:2,stake:10,estimatePercent:100}),RangeError);
});
test("sizes a long position from a fixed risk budget",()=>{
 const result=calculatePositionRisk({equity:10000,riskPercent:1,entry:100,stop:95,target:110,side:"long"});
 assert.equal(result.riskBudget,100);
 assert.equal(result.quantity,20);
 assert.equal(result.notional,2000);
 assert.equal(result.rewardRisk,2);
});
test("validates stop direction and risk cap",()=>{
 assert.throws(()=>calculatePositionRisk({equity:10000,riskPercent:1,entry:100,stop:101,side:"long"}),RangeError);
 assert.throws(()=>calculatePositionRisk({equity:10000,riskPercent:6,entry:100,stop:95}),RangeError);
});
test("calculates long and short paper P/L",()=>{
 assert.equal(calculatePnl({entry:100,exit:110,quantity:2,side:"buy"}),20);
 assert.equal(calculatePnl({entry:100,exit:90,quantity:2,side:"sell"}),20);
});

test("backtests a long/cash moving-average strategy with cost assumptions",()=>{
 const prices=[...Array.from({length:20},(_,i)=>120-i),...Array.from({length:50},(_,i)=>101+i*1.5)];
 const gross=backtestMovingAverage(prices,{fastPeriod:3,slowPeriod:7});
 const net=backtestMovingAverage(prices,{fastPeriod:3,slowPeriod:7,feeBps:5,slippageBps:5});
 assert.equal(gross.observations,prices.length);
 assert.ok(Number.isFinite(gross.strategyReturnPct));
 assert.ok(gross.closedTrades>=1);
 assert.ok(net.strategyReturnPct<gross.strategyReturnPct);
 assert.ok(net.maxDrawdownPct>=0);
});
test("rejects invalid backtest periods and price histories",()=>{
 assert.throws(()=>backtestMovingAverage([1,2,3],{fastPeriod:2,slowPeriod:2}),RangeError);
 assert.throws(()=>backtestMovingAverage([1,2,3,4,5],{fastPeriod:2,slowPeriod:4}),RangeError);
 assert.throws(()=>backtestMovingAverage([1,2,0,4,5,6,7],{fastPeriod:2,slowPeriod:4}),RangeError);
});

test("parses chronological closing prices from a CSV header",()=>{
 const values=parseCloseCsv('Date,Open,Close\n2025-01-02,10,12\n2025-01-01,9,11\n2025-01-03,12,13\n');
 assert.deepEqual(values,[11,12,13]);
});
test("rejects malformed or ambiguous price CSV files",()=>{
 assert.throws(()=>parseCloseCsv('Date,Open\n2025-01-01,1\n2025-01-02,2'),RangeError);
 assert.throws(()=>parseCloseCsv('Date,Close\n2025-01-01,10\n2025-01-01,11'),RangeError);
 assert.throws(()=>parseCloseCsv('Date,Close\n2025-01-01,not-a-price\n2025-01-02,11'),RangeError);
});

test("calculates bookmaker overround and normalized outcome probabilities",()=>{
 const result=calculateOverround([1.91,3.4,4.2]);
 assert.ok(result.overroundPct>0);
 assert.ok(Math.abs(result.fairProbabilities.reduce((a,b)=>a+b,0)-1)<1e-12);
 assert.ok(result.impliedProbabilitySum>1);
});
test("rejects incomplete or invalid outcome markets",()=>{
 assert.throws(()=>calculateOverround([2]),RangeError);
 assert.throws(()=>calculateOverround([2,1]),RangeError);
});

test("summarizes closed and open paper positions",()=>{
 const result=summarizePaperTrades([
  {side:"buy",entry:100,exit:110,quantity:2},
  {side:"sell",entry:100,exit:105,quantity:1},
  {side:"buy",entry:50,exit:null,quantity:3,markPrice:55}
 ]);
 assert.equal(result.totalTrades,3);
 assert.equal(result.closedTrades,2);
 assert.equal(result.openPositions,1);
 assert.equal(result.openNotional,150);
 assert.equal(result.markedPositions,1);
 assert.equal(result.unrealizedPnl,15);
 assert.equal(result.totalPnl,30);
 assert.equal(result.expectancy,7.5);
 assert.equal(result.averageWin,20);
 assert.equal(result.averageLoss,5);
 assert.equal(result.maxDrawdown,5);
 assert.equal(result.wins,1);
 assert.equal(result.losses,1);
 assert.equal(result.realizedPnl,15);
 assert.equal(result.winRatePct,50);
 assert.equal(result.profitFactor,4);
});
test("rejects malformed paper journal rows",()=>{
 assert.throws(()=>summarizePaperTrades([{side:"hold",entry:1,quantity:1,exit:null}]),RangeError);
});

test("calculates short position risk and American-odds market margin",()=>{
 const risk=calculatePositionRisk({equity:5000,riskPercent:2,entry:50,stop:55,target:40,side:"short"});
 assert.equal(risk.riskBudget,100);
 assert.equal(risk.quantity,20);
 assert.equal(risk.rewardRisk,2);
 const margin=calculateOverround([ -110, -110 ],"american");
 assert.ok(margin.overroundPct>0);
 assert.ok(Math.abs(margin.fairProbabilities.reduce((sum,value)=>sum+value,0)-1)<1e-12);
});
test("rejects unreasonable trade-journal sizes and invalid exits",()=>{
 assert.throws(()=>summarizePaperTrades(Array.from({length:5001},()=>({side:"buy",entry:1,exit:null,quantity:1}))),RangeError);
 assert.throws(()=>summarizePaperTrades([{side:"buy",entry:1,exit:0,quantity:1}]),RangeError);
});

test("marks short paper positions using inverse price movement",()=>{
 const result=summarizePaperTrades([{side:"sell",entry:200,exit:null,quantity:2,markPrice:180}]);
 assert.equal(result.openNotional,400);
 assert.equal(result.unrealizedPnl,40);
 assert.equal(result.markedPositions,1);
});
test("leaves unmarked positions out of unrealized P/L",()=>{
 const result=summarizePaperTrades([{side:"buy",entry:25,exit:null,quantity:4}]);
 assert.equal(result.openNotional,100);
 assert.equal(result.markedPositions,0);
 assert.equal(result.unrealizedPnl,0);
});

test("rejects numeric overflow instead of returning Infinity",()=>{
 assert.throws(()=>calculateOdds({odds:1e308,stake:1e308}),RangeError);
 assert.throws(()=>calculatePositionRisk({equity:1000,riskPercent:1,entry:1e-308,stop:5e-309}),RangeError);
 assert.throws(()=>calculatePnl({entry:1,exit:1e308,quantity:1e308}),RangeError);
});

test("calculates realized drawdown in chronological close order",()=>{
 const result=summarizePaperTrades([
  {side:"buy",entry:100,exit:10,quantity:1,closedAt:"2025-01-03T00:00:00Z"},
  {side:"buy",entry:100,exit:60,quantity:1,closedAt:"2025-01-02T00:00:00Z"},
  {side:"buy",entry:100,exit:200,quantity:1,closedAt:"2025-01-01T00:00:00Z"}
 ]);
 assert.equal(result.realizedPnl,-30);
 assert.equal(result.maxDrawdown,130);
 assert.equal(result.expectancy,-10);
});

test("settles hypothetical betting records with correct net profit",()=>{
 assert.deepEqual(settleHypotheticalBet({odds:2.5,stake:20,outcome:"won"}),{outcome:"won",profit:30,returned:50});
 assert.equal(settleHypotheticalBet({odds:2.5,stake:20,outcome:"lost"}).profit,-20);
 assert.equal(settleHypotheticalBet({odds:2.5,stake:20,outcome:"push"}).returned,20);
 assert.equal(settleHypotheticalBet({odds:2.5,stake:20,outcome:"void"}).profit,0);
});
test("summarizes pending and settled betting performance",()=>{
 const result=summarizeBetTracker([
  {odds:2,stake:10,outcome:"won"},
  {odds:3,stake:5,outcome:"lost"},
  {odds:1.5,stake:20,outcome:"push"},
  {odds:2,stake:10,outcome:null}
 ]);
 assert.equal(result.pending,1);
 assert.equal(result.settled,3);
 assert.equal(result.won,1);
 assert.equal(result.lost,1);
 assert.equal(result.push,1);
 assert.equal(result.netProfit,5);
 assert.equal(result.settledStake,35);
 assert.ok(Math.abs(result.roiPct-14.2857142857)<1e-8);
});
test("rejects invalid bet settlement and oversized journals",()=>{
 assert.throws(()=>settleHypotheticalBet({odds:1,stake:10,outcome:"won"}),RangeError);
 assert.throws(()=>settleHypotheticalBet({odds:2,stake:10,outcome:"maybe"}),RangeError);
 assert.throws(()=>summarizeBetTracker(Array.from({length:5001},()=>({odds:2,stake:1}))),RangeError);
});

test("backtests RSI mean reversion and Donchian breakout without look-ahead",()=>{
 const rsi=backtestStrategy([100,99,98,97,96,95,94,93,92,91,90,95,100,105,110,115,120],{strategy:"rsi",fastPeriod:3,slowPeriod:5,feeBps:5,slippageBps:5});
 assert.equal(rsi.strategy,"rsi");
 assert.ok(Number.isFinite(rsi.strategyReturnPct));
 assert.match(rsi.assumptions,/RSI/);
 const breakout=backtestStrategy(Array.from({length:40},(_,i)=>100+i),{strategy:"breakout",fastPeriod:3,slowPeriod:5});
 assert.equal(breakout.strategy,"breakout");
 assert.ok(Number.isFinite(breakout.strategyReturnPct));
 assert.ok(Number.isFinite(breakout.maxDrawdownPct));
 assert.match(breakout.assumptions,/Donchian/);
});
test("rejects unknown strategy and invalid backtest periods",()=>{
 assert.throws(()=>backtestStrategy([1,2,3,4,5,6,7,8],{strategy:"magic"}),/Choose SMA/);
 assert.throws(()=>backtestStrategy([1,2,3,4,5,6,7,8],{strategy:"breakout",fastPeriod:5,slowPeriod:4}),/Slow period/);
});
