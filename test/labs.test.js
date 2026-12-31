import test,{after} from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env,{
 NODE_ENV:"test",DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",APP_ORIGIN:"http://127.0.0.1:3000"
});
const {validateLabsState,validateLabsPreferences,mergeLabsCollection}=await import("../src/labs.js");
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
test("Concurrent Labs collection diffs preserve additions and deletions",()=>{
 const base=[{id:"base",name:"Base"}],current=[{id:"base",name:"Base"},{id:"other-tab",name:"Other tab"}];
 const merged=mergeLabsCollection(current,base,[{id:"new-item",name:"New item"},{id:"base",name:"Base"}]);
 assert.equal(merged.error,undefined);assert.deepEqual(merged.items.map(item=>item.id),["new-item","base","other-tab"]);
 const deleted=mergeLabsCollection(current,base,[]);assert.deepEqual(deleted.items.map(item=>item.id),["other-tab"]);
 const conflict=mergeLabsCollection([{id:"base",name:"Changed elsewhere"}],base,[{id:"base",name:"Changed here"}]);
 assert.equal(conflict.status,409);assert.match(conflict.error,/another tab/);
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
