import test,{after} from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env,{
 NODE_ENV:"test",DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",APP_ORIGIN:"http://127.0.0.1:3000",CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64)
});
const {pool}=await import("../src/db.js");
const {completeUsage,estimateTokenCost,getUsageSnapshot,ratesForProvider,reserveUsage,usageRatesFromEnv}=await import("../src/usage.js");
after(()=>pool.end());

test("cost estimates use configured per-million token rates",()=>{
 assert.equal(estimateTokenCost(1_000_000,2_000_000,{inputPerMillion:2,outputPerMillion:5}),12);
 assert.deepEqual(usageRatesFromEnv(JSON.stringify({aether:{inputPerMillion:1.5,outputPerMillion:3},openai:{inputPerMillion:-1,outputPerMillion:2}})),{aether:{inputPerMillion:1.5,outputPerMillion:3}});
 assert.deepEqual(usageRatesFromEnv("not json"),{});
 assert.equal(ratesForProvider({openai:{inputPerMillion:"bad",outputPerMillion:2}},"openai"),null);
});

test("usage snapshots separate completed work from in-flight reservations",async()=>{
 const db={query:async sql=>sql.includes("usage_budgets")?{rows:[{daily_request_limit:10,daily_cost_limit_usd:"2.00",hard_limit:true,soft_limit_percent:80}],rowCount:1}:{rows:[{requests:3,in_flight:1,input_tokens:100,output_tokens:50,estimated_cost_usd:"0.25",reserved_cost_usd:"0.10",average_latency_ms:"125",maximum_latency_ms:"250"}],rowCount:1}};
 const snapshot=await getUsageSnapshot("user-1",db);
 assert.equal(snapshot.used,3);assert.equal(snapshot.inFlight,1);assert.equal(snapshot.remaining,6);
 assert.equal(snapshot.estimatedCostUsd,0.25);assert.equal(snapshot.reservedCostUsd,0.1);assert.equal(snapshot.averageLatencyMs,125);
});

test("usage snapshots expose soft budget threshold warnings",async()=>{
 const db={query:async sql=>sql.includes("usage_budgets")?{rows:[{daily_request_limit:10,daily_cost_limit_usd:null,hard_limit:false,soft_limit_percent:50}],rowCount:1}:{rows:[{requests:6,in_flight:0}],rowCount:1}};
 const snapshot=await getUsageSnapshot("user-1",db);
 assert.equal(snapshot.hardLimit,false);assert.equal(snapshot.softLimitReached,true);
});

test("completion records actual tokens and the selected provider cost",async()=>{
 for(const rates of [{inputPerMillion:2,outputPerMillion:5},{openai:{inputPerMillion:2,outputPerMillion:5}}]){
  let update;
  const reservation={id:"usage-1",userId:"user-1",provider:"openai",model:"test-model",inputTokens:100,outputAllowanceTokens:50,rates};
  const db={query:async(sql,params)=>{update=params;return {rows:[{}],rowCount:1};}};
  await completeUsage(reservation,{outputText:"answer",inputTokens:1_000_000,outputTokens:2_000_000,provider:"openai",model:"test-model",latencyMs:25},db);
  assert.equal(update[3],1_000_000);assert.equal(update[4],2_000_000);assert.equal(update[5],2_000_000);assert.equal(update[6],12);assert.equal(update[7],25);
 }
});

test("hard request budgets reject before inserting a reservation",async t=>{
 const queries=[];
 t.mock.method(pool,"connect",async()=>({async query(sql,params){queries.push({sql,params});if(sql.includes("usage_budgets"))return {rows:[{daily_request_limit:1,daily_cost_limit_usd:null,hard_limit:true}],rowCount:1};if(sql.includes("count(*)::int AS requests"))return {rows:[{requests:1,estimated_cost_usd:"0"}],rowCount:1};return {rows:[],rowCount:0};},release(){}}));
 await assert.rejects(reserveUsage({userId:"user-1",provider:"aether",inputText:"hello"}),error=>error.code==="USAGE_LIMIT_EXCEEDED"&&error.status===429);
 assert.equal(queries.some(entry=>entry.sql.startsWith("INSERT INTO usage_events")),false);
});

test("a hard cost cap rejects an excessive estimate before inserting a reservation",async t=>{
 const queries=[];
 t.mock.method(pool,"connect",async()=>({async query(sql,params){queries.push({sql,params});if(sql.includes("usage_budgets"))return {rows:[{daily_request_limit:null,daily_cost_limit_usd:"0.00001",hard_limit:true}],rowCount:1};if(sql.includes("count(*)::int AS requests"))return {rows:[{requests:0,estimated_cost_usd:"0"}],rowCount:1};return {rows:[],rowCount:0};},release(){}}));
 await assert.rejects(reserveUsage({userId:"user-1",provider:"openai",inputText:"hello",rates:{openai:{inputPerMillion:1000,outputPerMillion:1000}}}),error=>error.code==="USAGE_COST_LIMIT_EXCEEDED"&&error.status===429);
 assert.equal(queries.some(entry=>entry.sql.startsWith("INSERT INTO usage_events")),false);
});

test("a cost cap fails closed when provider rates are missing",async t=>{
 t.mock.method(pool,"connect",async()=>({async query(sql){if(sql.includes("usage_budgets"))return {rows:[{daily_request_limit:null,daily_cost_limit_usd:"1.00",hard_limit:true}],rowCount:1};if(sql.includes("count(*)::int AS requests"))return {rows:[{requests:0,estimated_cost_usd:"0"}],rowCount:1};return {rows:[],rowCount:0};},release(){}}));
 await assert.rejects(reserveUsage({userId:"user-1",provider:"openai",inputText:"hello"}),error=>error.code==="USAGE_COST_RATES_REQUIRED"&&error.status===503);
});
