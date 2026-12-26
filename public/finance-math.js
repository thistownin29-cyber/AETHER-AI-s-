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
 if(!Number.isFinite(potentialReturn)||!Number.isFinite(potentialProfit)||ev!==null&&!Number.isFinite(ev))throw new RangeError("Odds and stake are too large to calculate safely.");
 return {decimalOdds:decimal,impliedProbability:implied,potentialReturn,potentialProfit,expectedValue:ev,probabilityEdge:estimate===null?null:estimate/100-implied};
}
export function calculatePositionRisk({equity,riskPercent,entry,stop,target=null,side="long"}){
 const e=Number(equity),p=Number(riskPercent),open=Number(entry),close=Number(stop),goal=target===null||target===""?null:Number(target);
 if(!Number.isFinite(e)||e<=0||!Number.isFinite(p)||p<=0||p>5||!Number.isFinite(open)||open<=0||!Number.isFinite(close)||close<=0)throw new RangeError("Enter positive equity, risk, entry and stop values; risk is capped at 5%.");
 if(side!=="long"&&side!=="short")throw new RangeError("Choose long or short.");
 if(side==="long"&&close>=open)throw new RangeError("A long position's stop must be below entry.");
 if(side==="short"&&close<=open)throw new RangeError("A short position's stop must be above entry.");
 const riskBudget=e*p/100,distance=Math.abs(open-close),quantity=riskBudget/distance;
 const targetValid=goal!==null&&Number.isFinite(goal)&&goal>0&&(side==="long"?goal>open:goal<open),notional=quantity*open,rewardRisk=targetValid?Math.abs(goal-open)/distance:null;
 if(![riskBudget,distance,quantity,notional].every(Number.isFinite)||rewardRisk!==null&&!Number.isFinite(rewardRisk))throw new RangeError("Position values are too large or too small to calculate safely.");
 return {riskBudget,stopDistance:distance,quantity,notional,rewardRisk};
}
export function calculatePnl({entry,exit,quantity,side="buy"}){
 const e=Number(entry),x=Number(exit),q=Number(quantity);
 if(!Number.isFinite(e)||e<=0||!Number.isFinite(x)||x<=0||!Number.isFinite(q)||q<=0||!["buy","sell"].includes(side))throw new RangeError("Invalid position values.");
 const pnl=(x-e)*q*(side==="buy"?1:-1);
 if(!Number.isFinite(pnl))throw new RangeError("Position P/L is outside the supported numeric range.");
 return pnl;
}

export function backtestStrategy(closes,{strategy="sma",fastPeriod=10,slowPeriod=30,feeBps=0,slippageBps=0}={}){
 const values=Array.isArray(closes)?closes.map(Number):[];
 const fast=Number(fastPeriod),slow=Number(slowPeriod),fees=Number(feeBps),slippage=Number(slippageBps);
 if(!["sma","rsi","breakout"].includes(strategy))throw new RangeError("Choose SMA crossover, RSI mean reversion or Donchian breakout.");
 if(!Number.isInteger(fast)||!Number.isInteger(slow)||fast<2||slow<=fast||slow>500)throw new RangeError("Slow period must be greater than fast period; periods must be valid integers.");
 if(values.length<slow+2||values.length>100000||values.some(v=>!Number.isFinite(v)||v<=0))throw new RangeError("Provide at least slow-period plus two valid positive closing prices (maximum 100,000 rows).");
 if(!Number.isFinite(fees)||fees<0||fees>500||!Number.isFinite(slippage)||slippage<0||slippage>500)throw new RangeError("Fees and slippage must be between 0 and 500 basis points per side.");
 const cost=(fees+slippage)/10000;
 let equity=1,peak=1,maxDrawdown=0,position=0,entryPrice=null,closedTrades=0,wins=0,grossWins=0,grossLosses=0;
 const startIndex=strategy==="breakout"?slow:slow-1;
 for(let i=startIndex;i<values.length-1;i++){
  let desired=position;
  if(strategy==="sma"){
   let fastSum=0,slowSum=0;
   for(let j=i-fast+1;j<=i;j++)fastSum+=values[j];
   for(let j=i-slow+1;j<=i;j++)slowSum+=values[j];
   desired=fastSum/fast>slowSum/slow?1:0;
  }else if(strategy==="rsi"){
   let gains=0,losses=0;
   for(let j=i-fast+1;j<=i;j++){const delta=values[j]-values[j-1];if(delta>0)gains+=delta;else losses-=delta;}
   const rsi=losses===0?(gains===0?50:100):100-(100/(1+gains/losses));
   desired=position===1?(rsi>=55?0:1):(rsi<=30?1:0);
  }else{
   let upper=-Infinity,lower=Infinity;
   for(let j=i-slow;j<i;j++)upper=Math.max(upper,values[j]);
   for(let j=i-fast;j<i;j++)lower=Math.min(lower,values[j]);
   desired=position===1?(values[i]<lower?0:1):(values[i]>upper?1:0);
  }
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
 return {strategy,strategyReturnPct:(equity-1)*100,buyHoldReturnPct:(values.at(-1)/values[startIndex]-1)*100,maxDrawdownPct:maxDrawdown*100,closedTrades,winRatePct:closedTrades?wins/closedTrades*100:null,profitFactor:grossLosses?grossWins/grossLosses:grossWins?null:0,finalEquity:equity,observations:values.length,fastPeriod:fast,slowPeriod:slow,feeBps:fees,slippageBps:slippage,assumptions:strategy==="rsi"?"Long/cash RSI mean reversion: enter at RSI ≤ 30, exit at RSI ≥ 55.":strategy==="breakout"?"Long/cash Donchian breakout: enter above prior slow-period high, exit below prior fast-period low.":"Long/cash simple moving-average crossover."};
}
export function backtestMovingAverage(closes,options={}){
 return backtestStrategy(closes,{...options,strategy:"sma"});
}

export function parseCloseCsv(source){
 if(typeof source!=="string"||source.length>5*1024*1024)throw new RangeError("CSV files must be 5 MB or smaller.");
 const rows=[];let row=[],field="",quoted=false;
 for(let i=0;i<source.length;i++){const ch=source[i];if(quoted){if(ch==='"'&&source[i+1]==='"'){field+='"';i++;}else if(ch==='"')quoted=false;else field+=ch;}else if(ch==='"'&&field==="")quoted=true;else if(ch===","){row.push(field.trim());field="";}else if(ch==="\n"||ch==="\r"){if(ch==="\r"&&source[i+1]==="\n")i++;row.push(field.trim());if(row.some(x=>x!==""))rows.push(row);row=[];field="";}else field+=ch;}
 if(quoted)throw new RangeError("CSV contains an unfinished quoted field.");row.push(field.trim());if(row.some(x=>x!==""))rows.push(row);
 if(rows.length<3)throw new RangeError("CSV needs a header and at least two data rows.");
 const headers=rows[0].map(x=>x.toLowerCase().replace(/[^a-z]/g,""));
 const closeIndex=headers.findIndex(x=>["close","adjclose","adjustedclose","closeprice","price","last"].includes(x));
 const dateIndex=headers.findIndex(x=>["date","datetime","timestamp","time"].includes(x));
 if(closeIndex<0)throw new RangeError("CSV must contain a Close, Adj Close, Price or Last column.");
 const values=[];
 for(let i=1;i<rows.length;i++){const raw=rows[i][closeIndex];if(raw===undefined||raw==="")continue;const value=Number(raw.replace(/[$,]/g,""));if(!Number.isFinite(value)||value<=0)throw new RangeError("Invalid closing price on CSV row "+(i+1)+".");const date=dateIndex<0?i:Date.parse(rows[i][dateIndex]);if(dateIndex>=0&&!Number.isFinite(date))throw new RangeError("Invalid date on CSV row "+(i+1)+".");values.push({date,value});if(values.length>100000)throw new RangeError("CSV exceeds the 100,000-row limit.");}
 if(dateIndex>=0){values.sort((a,b)=>a.date-b.date);for(let i=1;i<values.length;i++)if(values[i].date===values[i-1].date)throw new RangeError("CSV has duplicate timestamps. Use one closing price per date.");}
 return values.map(x=>x.value);
}

export function calculateOverround(oddsList,format="decimal"){
 if(!Array.isArray(oddsList)||oddsList.length<2||oddsList.length>50)throw new RangeError("Enter odds for 2 to 50 mutually exclusive outcomes.");
 const decimals=oddsList.map(value=>toDecimalOdds(value,format));
 const probabilities=decimals.map(value=>1/value),total=probabilities.reduce((sum,value)=>sum+value,0);
 return {overroundPct:(total-1)*100,impliedProbabilitySum:total,fairProbabilities:probabilities.map(value=>value/total),decimalOdds:decimals};
}

export function summarizePaperTrades(trades){
 if(!Array.isArray(trades)||trades.length>5000)throw new RangeError("Trade journal must contain no more than 5,000 records.");
 let realizedPnl=0,unrealizedPnl=0,openNotional=0,closedTrades=0,openPositions=0,markedPositions=0,wins=0,losses=0,grossProfit=0,grossLoss=0;
 const closed=[];
 for(const [index,trade] of trades.entries()){
  if(!trade||!["buy","sell"].includes(trade.side)||!Number.isFinite(Number(trade.entry))||Number(trade.entry)<=0||!Number.isFinite(Number(trade.quantity))||Number(trade.quantity)<=0)throw new RangeError("Trade journal contains an invalid position.");
  if(trade.exit===null||trade.exit===undefined){
   openPositions++;openNotional+=Number(trade.entry)*Number(trade.quantity);
   if(trade.markPrice!==null&&trade.markPrice!==undefined){if(!Number.isFinite(Number(trade.markPrice))||Number(trade.markPrice)<=0)throw new RangeError("Trade journal contains an invalid mark price.");unrealizedPnl+=calculatePnl({entry:trade.entry,exit:trade.markPrice,quantity:trade.quantity,side:trade.side});markedPositions++;}
   continue;
  }
  const pnl=calculatePnl({entry:trade.entry,exit:trade.exit,quantity:trade.quantity,side:trade.side});
  closedTrades++;realizedPnl+=pnl;closed.push({pnl,time:Date.parse(trade.closedAt||trade.createdAt||"")||index});
  if(pnl>0){wins++;grossProfit+=pnl;}else if(pnl<0){losses++;grossLoss+=Math.abs(pnl);}
 }
 closed.sort((a,b)=>a.time-b.time);
 let cumulative=0,peak=0,maxDrawdown=0;
 for(const trade of closed){cumulative+=trade.pnl;peak=Math.max(peak,cumulative);maxDrawdown=Math.max(maxDrawdown,peak-cumulative);}
 const totalPnl=realizedPnl+unrealizedPnl,expectancy=closedTrades?realizedPnl/closedTrades:null,averageWin=wins?grossProfit/wins:null,averageLoss=losses?grossLoss/losses:null;
 if(![openNotional,unrealizedPnl,realizedPnl,totalPnl,grossProfit,grossLoss,maxDrawdown].every(Number.isFinite)||expectancy!==null&&!Number.isFinite(expectancy))throw new RangeError("Trade journal totals exceed the supported numeric range.");
 return {totalTrades:trades.length,closedTrades,openPositions,openNotional,markedPositions,unrealizedPnl,realizedPnl,totalPnl,maxDrawdown,expectancy,averageWin,averageLoss,wins,losses,winRatePct:closedTrades?wins/closedTrades*100:null,profitFactor:grossLoss?grossProfit/grossLoss:grossProfit?null:0};
}

export function settleHypotheticalBet({odds,stake,outcome}){
 const decimal=toDecimalOdds(odds,"decimal"),amount=Number(stake);
 if(!Number.isFinite(amount)||amount<=0)throw new RangeError("Stake must be greater than zero.");
 if(!["won","lost","push","void"].includes(outcome))throw new RangeError("Choose won, lost, push or void.");
 const profit=outcome==="won"?amount*(decimal-1):outcome==="lost"?-amount:0;
 return {outcome,profit,returned:amount+profit};
}
export function summarizeBetTracker(bets){
 if(!Array.isArray(bets)||bets.length>5000)throw new RangeError("Bet journal must contain no more than 5,000 records.");
 let pending=0,won=0,lost=0,push=0,voided=0,settledStake=0,netProfit=0;
 for(const bet of bets){
  if(!bet||!Number.isFinite(Number(bet.odds))||Number(bet.odds)<=1||!Number.isFinite(Number(bet.stake))||Number(bet.stake)<=0)throw new RangeError("Bet journal contains an invalid entry.");
  if(!bet.outcome){pending++;continue;}
  const result=settleHypotheticalBet({odds:bet.odds,stake:bet.stake,outcome:bet.outcome});
  settledStake+=Number(bet.stake);netProfit+=result.profit;
  if(bet.outcome==="won")won++;else if(bet.outcome==="lost")lost++;else if(bet.outcome==="push")push++;else voided++;
 }
 if(!Number.isFinite(settledStake)||!Number.isFinite(netProfit))throw new RangeError("Bet journal totals exceed the supported numeric range.");
 return {total:bets.length,pending,won,lost,push,voided,settled:won+lost+push+voided,settledStake,netProfit,roiPct:settledStake?netProfit/settledStake*100:null};
}
