import test,{after} from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env,{
 NODE_ENV:"test",DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",APP_ORIGIN:"http://127.0.0.1:3000"
});
const {validateLabsState,validateLabsPreferences,validateLabsCollection,mergeLabsCollection,updateLabsCollection}=await import("../src/labs.js");
const {pool}=await import("../src/db.js");
const {buildPrompt,optimizePrompt,escapeHtml,highlightCode,evaluateWorkflowCondition}=await import("../public/labs-utils.js");
after(async()=>pool.end());

test("Labs state accepts bounded owner collections and personalization",()=>{
 const result=validateLabsState({state:{preferences:{theme:"midnight",accent:"mint",widgets:["activity"]},experiments:[{id:"experiment-1",prompt:"Hello"}]}});
 assert.equal(result.error,undefined);assert.equal(result.value.experiments[0].id,"experiment-1");
});
test("Labs state rejects unknown fields, unsafe keys, and oversized payloads",()=>{
 assert.match(validateLabsState({state:{unknown:true}}).error,/unsupported/);
 assert.match(validateLabsState(JSON.parse('{"state":{"experiments":[{"__proto__":{"polluted":true}}]}}')).error,/unsupported/);
 assert.match(validateLabsState({state:{experiments:Array.from({length:51},()=>({}))}}).error,/unsupported/);
 assert.match(validateLabsState({state:{codeProjects:[{code:"x".repeat(18001)}]}}).error,/too large/);
});
test("Personalization validation preserves backward-compatible defaults",()=>{
 assert.equal(validateLabsPreferences({preferences:{}}).error,undefined);
 assert.equal(validateLabsPreferences({preferences:{theme:"light",animations:false,notifications:{security:true}}}).error,undefined);
 assert.match(validateLabsPreferences({preferences:{theme:"neon"}}).error,/unsupported/);
 assert.match(validateLabsPreferences({preferences:{defaultModel:"bad model"}}).error,/unsupported/);
});
test("Labs LARP sessions have strict bounded records and collection validation",()=>{
 const session={id:"larp-1",name:"Night market",character:"A fictional courier",goal:"Deliver a letter",boundaries:"No touching",safeWord:"Pause",notes:"",createdAt:"2026-12-30T12:00:00.000Z",updatedAt:"2026-12-30T12:00:00.000Z"};
 const valid=validateLabsCollection({collection:"larpSessions",items:[session],baseItems:[]});
 assert.equal(valid.error,undefined);assert.equal(valid.name,"larpSessions");assert.deepEqual(valid.items,[session]);
 assert.equal(validateLabsState({state:{larpSessions:[session]}}).error,undefined);
 assert.match(validateLabsCollection({collection:"larpSessions",items:[{...session,unexpected:true}]}).error,/unsupported/);
 assert.match(validateLabsCollection({collection:"larpSessions",items:[{...session,name:""}]}).error,/unsupported/);
 assert.match(validateLabsCollection({collection:"preferences",items:[]}).error,/supported/);
 assert.match(validateLabsCollection({collection:"larpSessions",items:[session],baseItems:[{...session,unexpected:true}]}).error,/base/);
});

test("Concurrent Labs collection diffs preserve additions and deletions",()=>{
 const base=[{id:"base",name:"Base"}],current=[{id:"base",name:"Base"},{id:"other-tab",name:"Other tab"}];
 const merged=mergeLabsCollection(current,base,[{id:"new-item",name:"New item"},{id:"base",name:"Base"}]);
 assert.equal(merged.error,undefined);assert.deepEqual(merged.items.map(item=>item.id),["new-item","base","other-tab"]);
 const deleted=mergeLabsCollection(current,base,[]);assert.deepEqual(deleted.items.map(item=>item.id),["other-tab"]);
 const conflict=mergeLabsCollection([{id:"base",name:"Changed elsewhere"}],base,[{id:"base",name:"Changed here"}]);
 assert.equal(conflict.status,409);assert.match(conflict.error,/another tab/);
 const reordered=mergeLabsCollection([{id:"base",name:"Base",meta:{b:2,a:1}}],[{id:"base",name:"Base",meta:{a:1,b:2}}],[{id:"base",name:"Base",meta:{a:1,b:2}}]);
 assert.equal(reordered.error,undefined,"JSONB key order must not create a false conflict");
});

test("Labs LARP collection writes through the isolated transaction handler",async t=>{
 const session={id:"larp-1",name:"Night market",character:"A fictional courier",goal:"Deliver a letter",boundaries:"No touching",safeWord:"Pause",notes:"",createdAt:"2026-12-30T12:00:00.000Z",updatedAt:"2026-12-30T12:00:00.000Z"};
 const queries=[];
 t.mock.method(pool,"connect",async()=>({async query(sql,params){
  queries.push({sql,params});
  if(sql.includes("SELECT state FROM labs_workspace_state"))return {rows:[{state:{}}]};
  if(sql.includes("UPDATE labs_workspace_state"))return {rows:[{state:{larpSessions:[session]},updated_at:session.updatedAt}]};
  return {rows:[]};
 },release(){}}));
 const res={statusCode:200,status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};
 await updateLabsCollection({user:{id:"user-1"},body:{collection:"larpSessions",items:[session],baseItems:[]}},res);
 assert.equal(res.statusCode,200);assert.deepEqual(res.body.state.larpSessions,[session]);assert.equal(res.body.source,"account");
 assert.equal(queries.filter(query=>query.sql==="BEGIN").length,1);assert.equal(queries.filter(query=>query.sql==="COMMIT").length,1);
});

test("Prompt tools are deterministic and do not invent a quality score",()=>{
 const prompt=buildPrompt({goal:"Ship a safe release",audience:"Maintainers",constraints:"No unsupported claims"}, "planning");
 assert.match(prompt,/Ship a safe release/);assert.match(prompt,/No unsupported claims/);assert.match(prompt,/risks/);
 assert.equal(optimizePrompt(prompt),optimizePrompt(prompt));assert.match(optimizePrompt(prompt),/uncertainty/);
});
test("Code highlighting escapes markup and workflow conditions are explicit",()=>{
 assert.equal(escapeHtml(`<img src=x onerror="alert(1)">`),"&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
 const highlighted=highlightCode(`const x = "<script>"; // safe`);assert.match(highlighted,/labs-code-keyword/);assert.doesNotMatch(highlighted,/<script>/);
 assert.equal(evaluateWorkflowCondition("nonempty"," hello "),true);assert.equal(evaluateWorkflowCondition("nonempty"," "),false);
 assert.equal(evaluateWorkflowCondition("contains","Alpha beta","ALPHA"),true);assert.equal(evaluateWorkflowCondition("always",""),true);
});
