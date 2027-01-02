import {pool} from "./db.js";
import {estimateTokens} from "./platform-utils.js";

const PROVIDERS=new Set(["aether","nemotron","adnyeus","auto","openai","anthropic","gemini","openrouter"]);
const DEFAULT_OUTPUT_ALLOWANCE=1024;

export function usageError(message,code="USAGE_LIMIT_EXCEEDED"){
 return Object.assign(new Error(message),{status:429,code});
}

function outputAllowance(value){
 const number=Number(value);
 return Number.isFinite(number)?Math.min(1_000_000,Math.max(0,Math.floor(number))):DEFAULT_OUTPUT_ALLOWANCE;
}

export function ratesForProvider(rates,provider){
 if(!rates||typeof rates!=="object"||Array.isArray(rates))return null;
 const selected=rates[provider==="auto"||provider==="nemotron"?"aether":provider]||rates[provider];
 if(!selected||typeof selected!=="object"||Array.isArray(selected))return null;
 const input=Number(selected.inputPerMillion),output=Number(selected.outputPerMillion);
 if(!Number.isFinite(input)||!Number.isFinite(output)||input<0||output<0)return null;
 return {inputPerMillion:input,outputPerMillion:output};
}

export function estimateTokenCost(inputTokens,outputTokens,rates={}){
 const input=Math.max(0,Number(inputTokens)||0),output=Math.max(0,Number(outputTokens)||0);
 const rate=Number(rates?.inputPerMillion??0),outputRate=Number(rates?.outputPerMillion??0);
 if(!Number.isFinite(rate)||!Number.isFinite(outputRate)||rate<0||outputRate<0)return 0;
 return Math.round((input*rate+output*outputRate)/1_000_000*100_000_000)/100_000_000;
}

export function estimateRequestCost(inputText,outputAllowanceTokens=DEFAULT_OUTPUT_ALLOWANCE,rates={}){
 return estimateTokenCost(estimateTokens(inputText),outputAllowance(outputAllowanceTokens),rates);
}

export async function getUsageSnapshot(userId,db=pool){
 const [budgetResult,totalsResult]=await Promise.all([
  db.query("SELECT daily_request_limit,daily_cost_limit_usd,hard_limit,soft_limit_percent FROM usage_budgets WHERE user_id=$1",[userId]),
  db.query(`SELECT
   count(*) FILTER (WHERE status='completed')::int AS requests,
   count(*) FILTER (WHERE status='processing')::int AS in_flight,
   COALESCE(sum(input_tokens) FILTER (WHERE status='completed'),0)::int AS input_tokens,
   COALESCE(sum(output_tokens) FILTER (WHERE status='completed'),0)::int AS output_tokens,
   COALESCE(sum(estimated_cost_usd) FILTER (WHERE status='completed'),0)::text AS estimated_cost_usd,
   COALESCE(sum(estimated_cost_usd) FILTER (WHERE status='processing'),0)::text AS reserved_cost_usd,
   COALESCE(avg(latency_ms) FILTER (WHERE status='completed' AND latency_ms IS NOT NULL),0)::int AS average_latency_ms,
   COALESCE(max(latency_ms) FILTER (WHERE status='completed'),0)::int AS maximum_latency_ms
   FROM usage_events WHERE user_id=$1 AND usage_date=CURRENT_DATE`,[userId])
 ]);
 const budget=budgetResult.rows[0]||{},totals=totalsResult.rows[0]||{};
 const dailyLimit=budget.daily_request_limit===null||budget.daily_request_limit===undefined?null:Number(budget.daily_request_limit);
 const costLimit=budget.daily_cost_limit_usd===null||budget.daily_cost_limit_usd===undefined?null:Number(budget.daily_cost_limit_usd);
 const used=Number(totals.requests||0),inFlight=Number(totals.in_flight||0),estimatedCost=Number(totals.estimated_cost_usd||0),reservedCost=Number(totals.reserved_cost_usd||0);
 const hardLimit=budget.hard_limit!==false,softLimitPercent=Number(budget.soft_limit_percent||80);
 const unlimited=dailyLimit===null&&costLimit===null;
 const requestLoad=used+inFlight,costLoad=estimatedCost+reservedCost;
 const requestRatio=dailyLimit===null?0:requestLoad/dailyLimit,costRatio=costLimit===null?0:costLoad/costLimit;
 return {
  used,inFlight,dailyLimit,
  remaining:dailyLimit===null?null:Math.max(0,dailyLimit-requestLoad),unlimited,
  hardLimit,softLimitPercent,softLimitReached:requestRatio>=softLimitPercent/100||costRatio>=softLimitPercent/100,
  estimatedCostUsd:estimatedCost,reservedCostUsd:reservedCost,
  costLimitUsd:costLimit,costRemainingUsd:costLimit===null?null:Math.max(0,costLimit-costLoad),
  inputTokens:Number(totals.input_tokens||0),outputTokens:Number(totals.output_tokens||0),
  averageLatencyMs:Number(totals.average_latency_ms||0),maximumLatencyMs:Number(totals.maximum_latency_ms||0),
  costBasis:"Estimated from request/response text and optional server-configured token rates; provider billing is authoritative"
 };
}

export async function getUsage(req,res){
 const [snapshot,events]=await Promise.all([
  getUsageSnapshot(req.user.id),
  pool.query("SELECT id,provider,model,input_tokens,output_tokens,estimated_cost_usd,latency_ms,created_at FROM usage_events WHERE user_id=$1 AND status='completed' ORDER BY created_at DESC LIMIT 20",[req.user.id])
 ]);
 res.json({...snapshot,events:events.rows});
}

export async function updateUsageBudget(req,res){
 const body=req.body&&typeof req.body==="object"&&!Array.isArray(req.body)?req.body:{};
 const dailyRequestLimit=body.dailyRequestLimit===undefined||body.dailyRequestLimit===null?null:body.dailyRequestLimit;
 const dailyCostLimitUsd=body.dailyCostLimitUsd===undefined||body.dailyCostLimitUsd===null?null:body.dailyCostLimitUsd;
 const hardLimit=body.hardLimit===undefined?true:body.hardLimit,softLimitPercent=body.softLimitPercent===undefined?80:body.softLimitPercent;
 if(dailyRequestLimit!==null&&(!Number.isInteger(dailyRequestLimit)||dailyRequestLimit<1||dailyRequestLimit>100000))return res.status(400).json({error:"Daily request limit must be an integer from 1 to 100,000, or null."});
 if(dailyCostLimitUsd!==null&&(typeof dailyCostLimitUsd!=="number"||!Number.isFinite(dailyCostLimitUsd)||dailyCostLimitUsd<0||dailyCostLimitUsd>100000))return res.status(400).json({error:"Daily cost limit must be a non-negative number up to 100,000 USD, or null."});
 if(typeof hardLimit!=="boolean"||!Number.isInteger(softLimitPercent)||softLimitPercent<1||softLimitPercent>100)return res.status(400).json({error:"Choose hardLimit and a soft-limit percentage from 1 to 100."});
 const result=await pool.query(`INSERT INTO usage_budgets(user_id,daily_request_limit,daily_cost_limit_usd,hard_limit,soft_limit_percent)
  VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id) DO UPDATE SET daily_request_limit=EXCLUDED.daily_request_limit,daily_cost_limit_usd=EXCLUDED.daily_cost_limit_usd,hard_limit=EXCLUDED.hard_limit,soft_limit_percent=EXCLUDED.soft_limit_percent,updated_at=now()
  RETURNING daily_request_limit,daily_cost_limit_usd,hard_limit,soft_limit_percent`,[req.user.id,dailyRequestLimit,dailyCostLimitUsd,hardLimit,softLimitPercent]);
 const snapshot=await getUsageSnapshot(req.user.id);
 res.json({budget:result.rows[0],usage:snapshot});
}

function budgetValues(budget={}){
 return {
  dailyLimit:budget.daily_request_limit===null||budget.daily_request_limit===undefined?null:Number(budget.daily_request_limit),
  costLimit:budget.daily_cost_limit_usd===null||budget.daily_cost_limit_usd===undefined?null:Number(budget.daily_cost_limit_usd),
  hardLimit:budget.hard_limit!==false
 };
}

function checkBudget({budget,requests,cost,estimatedCost}){
 const {dailyLimit,costLimit,hardLimit}=budgetValues(budget);
 if(!hardLimit)return;
 if(dailyLimit!==null&&requests+1>dailyLimit)throw usageError("Your daily request budget is exhausted. Increase the limit or wait until tomorrow.");
 if(costLimit!==null){
  if(estimatedCost===null)throw Object.assign(new Error("A daily cost limit requires server-configured token rates for the selected provider. Configure AI_COST_RATES_JSON or remove the cost limit."),{status:503,code:"USAGE_COST_RATES_REQUIRED"});
  if(cost+estimatedCost>costLimit)throw usageError("This request is estimated to exceed your daily cost budget. Lower the request size or increase the limit.","USAGE_COST_LIMIT_EXCEEDED");
 }
}

export async function assertUsageAllowed(userId,inputText,outputAllowanceTokens=DEFAULT_OUTPUT_ALLOWANCE,rates={}){
 const snapshot=await getUsageSnapshot(userId),providerRates=ratesForProvider(rates,"auto");
 const estimatedCost=snapshot.costLimitUsd===null?0:estimateRequestCost(inputText,outputAllowanceTokens,providerRates||{});
 if(snapshot.costLimitUsd!==null&&!providerRates&&snapshot.hardLimit)throw Object.assign(new Error("A daily cost limit requires server-configured token rates. Configure AI_COST_RATES_JSON or remove the cost limit."),{status:503,code:"USAGE_COST_RATES_REQUIRED"});
 checkBudget({budget:{daily_request_limit:snapshot.dailyLimit,daily_cost_limit_usd:snapshot.costLimitUsd,hard_limit:snapshot.hardLimit},requests:snapshot.used+snapshot.inFlight,cost:snapshot.estimatedCostUsd+snapshot.reservedCostUsd,estimatedCost:snapshot.costLimitUsd===null?0:estimatedCost});
 return snapshot;
}

export async function reserveUsage({userId,conversationId=null,provider,model,inputText,inputAllowanceTokens=0,outputAllowanceTokens=DEFAULT_OUTPUT_ALLOWANCE,rates={}}){
 if(!PROVIDERS.has(provider))throw Object.assign(new Error("Choose a supported AI provider."),{status:400});
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  // Serialize budget decisions for one account. The lock is transaction-scoped
  // and a hash collision only causes harmless extra serialization.
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",[userId]);
  await client.query("DELETE FROM usage_events WHERE user_id=$1 AND status='processing' AND created_at<now()-interval '30 minutes'",[userId]);
  const budgetResult=await client.query("SELECT daily_request_limit,daily_cost_limit_usd,hard_limit,soft_limit_percent FROM usage_budgets WHERE user_id=$1 FOR UPDATE",[userId]);
  const totalsResult=await client.query(`SELECT
   count(*)::int AS requests,COALESCE(sum(estimated_cost_usd),0)::text AS estimated_cost_usd
   FROM usage_events WHERE user_id=$1 AND usage_date=CURRENT_DATE`,[userId]);
  const reservedInputAllowance=Number.isFinite(Number(inputAllowanceTokens))?Math.max(0,Math.floor(Number(inputAllowanceTokens))):0;
  const inputTokens=estimateTokens(inputText)+reservedInputAllowance,allowance=outputAllowance(outputAllowanceTokens);
  const providerRates=ratesForProvider(rates,provider),estimatedCost=estimateTokenCost(inputTokens,allowance,providerRates||{});
  checkBudget({budget:budgetResult.rows[0],requests:Number(totalsResult.rows[0]?.requests||0),cost:Number(totalsResult.rows[0]?.estimated_cost_usd||0),estimatedCost:providerRates?estimatedCost:null});
  const reservedModel=model||(provider==="auto"?"aether-core":"provider-default");
  const inserted=await client.query(`INSERT INTO usage_events(user_id,conversation_id,provider,model,status,input_tokens,output_tokens,estimated_output_tokens,estimated_cost_usd)
   VALUES($1,$2,$3,$4,'processing',$5,0,$6,$7) RETURNING id,created_at`,[userId,conversationId,provider,reservedModel,inputTokens,allowance,estimatedCost]);
  await client.query("COMMIT");
  return {id:inserted.rows[0].id,userId,conversationId,provider,model:reservedModel,inputTokens,outputAllowanceTokens:allowance,estimatedCostUsd:estimatedCost,rates:providerRates};
 }catch(error){await client.query("ROLLBACK").catch(()=>{});throw error;}
 finally{client.release();}
}

function ratesForCompletion(rates,provider){
 if(rates&&typeof rates==="object"&&!Array.isArray(rates)&&("inputPerMillion" in rates||"outputPerMillion" in rates))return ratesForProvider({[provider]:rates},provider);
 return ratesForProvider(rates,provider);
}

export async function completeUsage(reservation,{outputText,inputTokens,outputTokens:suppliedOutputTokens,provider,model,latencyMs,rates={}},db=pool){
 const hasOutput=outputText!==null&&outputText!==undefined;
 const actualInputTokens=inputTokens===null||inputTokens===undefined?reservation.inputTokens:Math.max(0,Math.floor(Number(inputTokens)||0));
 const actualOutputTokens=suppliedOutputTokens!==null&&suppliedOutputTokens!==undefined?Math.max(0,Math.floor(Number(suppliedOutputTokens)||0)):hasOutput?estimateTokens(outputText):0;
 const costOutputTokens=(suppliedOutputTokens===null||suppliedOutputTokens===undefined)&&!hasOutput?reservation.outputAllowanceTokens:actualOutputTokens;
 const providerRates=ratesForCompletion(reservation.rates||rates,provider||reservation.provider);
 const cost=estimateTokenCost(actualInputTokens,costOutputTokens,providerRates||{});
 const latency=latencyMs===null||latencyMs===undefined?null:Number.isFinite(Number(latencyMs))?Math.max(0,Math.round(Number(latencyMs))):null;
 const result=await db.query(`UPDATE usage_events SET status='completed',provider=$2,model=$3,input_tokens=$4,output_tokens=$5,estimated_output_tokens=$6,estimated_cost_usd=$7,latency_ms=$8,completed_at=now()
  WHERE id=$1 AND user_id=$9 AND status='processing' RETURNING id,provider,model,input_tokens,output_tokens,estimated_cost_usd,latency_ms,completed_at`,[reservation.id,provider||reservation.provider,model||reservation.model,actualInputTokens,actualOutputTokens,costOutputTokens,cost,latency,reservation.userId]);
 if(!result.rowCount)throw Object.assign(new Error("The usage reservation is no longer active."),{status:409,code:"USAGE_RESERVATION_EXPIRED"});
 return result.rows[0];
}

export async function cancelUsage(reservation,db=pool){
 if(!reservation?.id)return;
 await db.query("DELETE FROM usage_events WHERE id=$1 AND user_id=$2 AND status='processing'",[reservation.id,reservation.userId]);
}

// Direct completed-event recording is retained for batch imports and tests.
// Chat requests use reserveUsage/completeUsage so in-flight work is accounted for.
export async function recordUsage({userId,conversationId=null,provider,model,inputText,outputText,outputAllowanceTokens,outputAllowance:legacyOutputAllowance,rates={},latencyMs=null}){
 if(!PROVIDERS.has(provider))return null;
 const allowance=outputAllowanceTokens??legacyOutputAllowance??DEFAULT_OUTPUT_ALLOWANCE;
 const inputTokens=estimateTokens(inputText),hasOutput=outputText!==null&&outputText!==undefined;
 const outputTokens=hasOutput?estimateTokens(outputText):0,costOutputTokens=hasOutput?outputTokens:outputAllowance(allowance);
 const cost=estimateTokenCost(inputTokens,costOutputTokens,ratesForProvider(rates,provider)||{});
 const latency=latencyMs===null||latencyMs===undefined?null:Number.isFinite(Number(latencyMs))?Math.max(0,Math.round(Number(latencyMs))):null;
 const result=await pool.query(`INSERT INTO usage_events(user_id,conversation_id,provider,model,status,input_tokens,output_tokens,estimated_output_tokens,estimated_cost_usd,latency_ms,completed_at)
  VALUES($1,$2,$3,$4,'completed',$5,$6,$7,$8,$9,now()) RETURNING id,created_at`,[userId,conversationId,provider,model||"provider-default",inputTokens,outputTokens,costOutputTokens,cost,latency]);
 return result.rows[0];
}

export function usageRatesFromEnv(value=process.env.AI_COST_RATES_JSON){
 if(!value)return {};
 try{
  const parsed=JSON.parse(value);
  if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return {};
  const output={};
  for(const [provider,rates] of Object.entries(parsed).slice(0,10)){
   if(!PROVIDERS.has(provider)||!rates||typeof rates!=="object"||Array.isArray(rates))continue;
   const input=Number(rates.inputPerMillion),outputRate=Number(rates.outputPerMillion);
   if(Number.isFinite(input)&&Number.isFinite(outputRate)&&input>=0&&outputRate>=0&&input<=1_000_000&&outputRate<=1_000_000)output[provider]={inputPerMillion:input,outputPerMillion:outputRate};
  }
  return output;
 }catch{return {};}
}
