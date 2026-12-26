export function toDecimalOdds(value,format="decimal"){
 const n=Number(value);
 if(!Number.isFinite(n))throw new RangeError("Odds must be a finite number.");
 if(format==="decimal"){if(n<=1)throw new RangeError("Decimal odds must be greater than 1.");return n;}
 if(format==="american"){if(n===0)throw new RangeError("American odds cannot be zero.");return n>0?1+n/100:1+100/Math.abs(n);}
 throw new RangeError("Unsupported odds format.");
}
export function calculateOdds({odds,format="decimal",stake,estimatePercent=null,bankroll=null}){
 const decimal=toDecimalOdds(odds,format),s=Number(stake);
 if(!Number.isFinite(s)||s<=0)throw new RangeError("Stake must be greater than zero.");
 const cap=bankroll===null||bankroll===""?null:Number(bankroll);
 if(cap!==null&&(!Number.isFinite(cap)||cap<0))throw new RangeError("Bankroll must be zero or greater.");
 if(cap!==null&&s>cap)throw new RangeError("Stake exceeds the bankroll limit.");
 const implied=1/decimal,estimate=estimatePercent===null||estimatePercent===""?null:Number(estimatePercent);
 if(estimate!==null&&(!Number.isFinite(estimate)||estimate<=0||estimate>=100))throw new RangeError("Estimated probability must be between 0 and 100.");
 const potentialReturn=s*decimal,potentialProfit=potentialReturn-s;
 const ev=estimate===null?null:s*((estimate/100)*(decimal-1)-(1-estimate/100));
 return {decimalOdds:decimal,impliedProbability:implied,potentialReturn,potentialProfit,expectedValue:ev,probabilityEdge:estimate===null?null:estimate/100-implied};
}
export function calculatePositionRisk({equity,riskPercent,entry,stop,target=null,side="long"}){
 const e=Number(equity),p=Number(riskPercent),open=Number(entry),close=Number(stop),goal=target===null||target===""?null:Number(target);
 if(!Number.isFinite(e)||e<=0||!Number.isFinite(p)||p<=0||p>5||!Number.isFinite(open)||open<=0||!Number.isFinite(close)||close<=0)throw new RangeError("Enter positive equity, risk, entry and stop values; risk is capped at 5%.");
 if(side!=="long"&&side!=="short")throw new RangeError("Choose long or short.");
 if(side==="long"&&close>=open)throw new RangeError("A long position's stop must be below entry.");
 if(side==="short"&&close<=open)throw new RangeError("A short position's stop must be above entry.");
 const riskBudget=e*p/100,distance=Math.abs(open-close),quantity=riskBudget/distance;
 const targetValid=goal!==null&&Number.isFinite(goal)&&goal>0&&(side==="long"?goal>open:goal<open);
 return {riskBudget,stopDistance:distance,quantity,notional:quantity*open,rewardRisk:targetValid?Math.abs(goal-open)/distance:null};
}
export function calculatePnl({entry,exit,quantity,side="buy"}){
 const e=Number(entry),x=Number(exit),q=Number(quantity);
 if(!Number.isFinite(e)||e<=0||!Number.isFinite(x)||x<=0||!Number.isFinite(q)||q<=0||!["buy","sell"].includes(side))throw new RangeError("Invalid position values.");
 return (x-e)*q*(side==="buy"?1:-1);
}

export function backtestMovingAverage(closes,{fastPeriod=10,slowPeriod=30,feeBps=0,slippageBps=0}={}){
 const values=Array.isArray(closes)?closes.map(Number):[];
 const fast=Number(fastPeriod),slow=Number(slowPeriod),fees=Number(feeBps),slippage=Number(slippageBps);
 if(!Number.isInteger(fast)||!Number.isInteger(slow)||fast<2||slow<=fast||slow>500)throw new RangeError("Slow period must be greater than fast period; periods must be valid integers.");
 if(values.length<slow+2||values.length>100000||values.some(v=>!Number.isFinite(v)||v<=0))throw new RangeError("Provide at least slow-period plus two valid positive closing prices (maximum 100,000 rows).");
 if(!Number.isFinite(fees)||fees<0||fees>500||!Number.isFinite(slippage)||slippage<0||slippage>500)throw new RangeError("Fees and slippage must be between 0 and 500 basis points per side.");
 const cost=(fees+slippage)/10000;
 let equity=1,peak=1,maxDrawdown=0,position=0,entryPrice=null,closedTrades=0,wins=0,grossWins=0,grossLosses=0;
 for(let i=slow-1;i<values.length-1;i++){
  let fastSum=0,slowSum=0;
  for(let j=i-fast+1;j<=i;j++)fastSum+=values[j];
  for(let j=i-slow+1;j<=i;j++)slowSum+=values[j];
  const desired=fastSum/fast>slowSum/slow?1:0;
  if(desired!==position){
   equity*=1-cost;
   if(desired===1)entryPrice=values[i];
   else if(entryPrice!==null){const tradeReturn=values[i]/entryPrice-1-2*cost;closedTrades++;if(tradeReturn>0){wins++;grossWins+=tradeReturn;}else grossLosses+=Math.abs(tradeReturn);entryPrice=null;}
   position=desired;
  }
  const intervalReturn=position*(values[i+1]/values[i]-1);
  equity*=1+intervalReturn;
  peak=Math.max(peak,equity);
  maxDrawdown=Math.max(maxDrawdown,(peak-equity)/peak);
 }
 if(position===1&&entryPrice!==null){equity*=1-cost;const tradeReturn=values.at(-1)/entryPrice-1-2*cost;closedTrades++;if(tradeReturn>0){wins++;grossWins+=tradeReturn;}else grossLosses+=Math.abs(tradeReturn);peak=Math.max(peak,equity);maxDrawdown=Math.max(maxDrawdown,(peak-equity)/peak);}
 return {strategyReturnPct:(equity-1)*100,buyHoldReturnPct:(values.at(-1)/values[slow-1]-1)*100,maxDrawdownPct:maxDrawdown*100,closedTrades,winRatePct:closedTrades?wins/closedTrades*100:null,profitFactor:grossLosses?grossWins/grossLosses:grossWins?null:0,finalEquity:equity,observations:values.length,fastPeriod:fast,slowPeriod:slow,feeBps:fees,slippageBps:slippage};
}
