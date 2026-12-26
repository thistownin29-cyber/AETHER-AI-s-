const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
export function evaluateTradeCandidate(input){
 if(!input||typeof input!=="object")throw new RangeError("A candidate is required.");
 const symbol=String(input.symbol||"").trim().toUpperCase();
 const side=input.side;
 const entry=Number(input.entry),stop=Number(input.stop),target=Number(input.target);
 const probability=Number(input.winProbabilityPct),riskPct=Number(input.riskPct);
 const dataAgeHours=Number(input.dataAgeHours),thesisScore=Number(input.thesisScore),catalystScore=Number(input.catalystScore);
 if(!/^[A-Z0-9._-]{1,16}$/.test(symbol))throw new RangeError("Enter a valid ticker symbol.");
 if(!["long","short"].includes(side))throw new RangeError("Choose long or short.");
 if(![entry,stop,target].every(Number.isFinite)||entry<=0||stop<=0||target<=0)throw new RangeError("Entry, stop and target must be positive prices.");
 if(side==="long"&&(stop>=entry||target<=entry))throw new RangeError("For a long, stop must be below entry and target above entry.");
 if(side==="short"&&(stop<=entry||target>=entry))throw new RangeError("For a short, stop must be above entry and target below entry.");
 if(!Number.isFinite(probability)||probability<1||probability>99)throw new RangeError("Estimated win probability must be between 1% and 99%.");
 if(!Number.isFinite(riskPct)||riskPct<=0||riskPct>2)throw new RangeError("Per-trade account risk must be greater than 0% and no more than 2%.");
 if(!Number.isFinite(dataAgeHours)||dataAgeHours<0||dataAgeHours>720)throw new RangeError("Data age must be between 0 and 720 hours.");
 if(!Number.isFinite(thesisScore)||thesisScore<0||thesisScore>5||!Number.isFinite(catalystScore)||catalystScore<0||catalystScore>5)throw new RangeError("Thesis and catalyst scores must be between 0 and 5.");
 const riskDistance=Math.abs(entry-stop),rewardDistance=Math.abs(target-entry),rewardRisk=rewardDistance/riskDistance;
 const p=probability/100,expectedR=p*rewardRisk-(1-p);
 const freshness=dataAgeHours<=1?1:dataAgeHours<=6?.85:dataAgeHours<=24?.6:dataAgeHours<=72?.25:0;
 const score=clamp(50+expectedR*18+thesisScore*2.5+catalystScore*1.5+freshness*8,0,100);
 const blockers=[];
 if(rewardRisk<1.5)blockers.push("Reward-to-risk is below the 1.5R minimum.");
 if(expectedR<=0)blockers.push("Estimated expectancy is not positive.");
 if(dataAgeHours>24)blockers.push("Price or research data is older than 24 hours.");
 if(thesisScore<2.5)blockers.push("The investment thesis is too weak or incomplete.");
 if(catalystScore<1.5)blockers.push("No sufficiently clear catalyst or reason for timing was supplied.");
 const decision=blockers.length?"reject":"review";
 return {symbol,side,entry,stop,target,winProbabilityPct:probability,riskPct,dataAgeHours,thesisScore,catalystScore,rewardRisk,expectedR,score:Number(score.toFixed(2)),decision,blockers,createdAt:new Date().toISOString(),approval:"pending"};
}
export function rankTradeCandidates(candidates){
 if(!Array.isArray(candidates)||candidates.length>100)throw new RangeError("Provide no more than 100 candidates.");
 return candidates.map(candidate=>evaluateTradeCandidate(candidate)).sort((a,b)=>Number(b.decision==="review")-Number(a.decision==="review")||b.score-a.score||b.expectedR-a.expectedR);
}
