import test from "node:test";
import assert from "node:assert/strict";
import {toDecimalOdds,calculateOdds,calculatePositionRisk,calculatePnl} from "../public/finance-math.js";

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
 assert.equal(result.expectedValue,2);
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
