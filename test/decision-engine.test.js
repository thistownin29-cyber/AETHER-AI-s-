import test from "node:test";
import assert from "node:assert/strict";
import {evaluateTradeCandidate,rankTradeCandidates} from "../public/decision-engine.js";
const good={symbol:"NVDA",side:"long",entry:100,stop:95,target:115,winProbabilityPct:55,riskPct:1,dataAgeHours:1,thesisScore:4,catalystScore:3};
test("scores a candidate using risk, reward, probability and evidence freshness",()=>{
 const result=evaluateTradeCandidate(good);
 assert.equal(result.rewardRisk,3);
 assert.ok(result.expectedR>0);
 assert.equal(result.decision,"review");
 assert.equal(result.approval,"pending");
 assert.ok(result.score>50);
});
test("rejects stale, weak or negative-expectancy candidates",()=>{
 const stale=evaluateTradeCandidate({...good,dataAgeHours:25});
 assert.equal(stale.decision,"reject");
 assert.ok(stale.blockers.some(x=>x.includes("older than 24 hours")));
 const weak=evaluateTradeCandidate({...good,target:104});
 assert.equal(weak.decision,"reject");
 const negative=evaluateTradeCandidate({...good,winProbabilityPct:20});
 assert.equal(negative.decision,"reject");
});
test("validates directional prices and hard risk cap",()=>{
 assert.throws(()=>evaluateTradeCandidate({...good,stop:101}),RangeError);
 assert.throws(()=>evaluateTradeCandidate({...good,riskPct:2.1}),RangeError);
 assert.throws(()=>evaluateTradeCandidate({...good,side:"short"}),RangeError);
});
test("ranks reviewable candidates above rejected candidates",()=>{
 const ranked=rankTradeCandidates([{...good,dataAgeHours:48},{...good,symbol:"MSFT"}]);
 assert.equal(ranked[0].symbol,"MSFT");
 assert.equal(ranked[0].decision,"review");
 assert.equal(ranked[1].decision,"reject");
});
