import test,{after} from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env,{
 NODE_ENV:"test",DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",APP_ORIGIN:"http://127.0.0.1:3000",CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64)
});
const {chat}=await import("../src/chat.js");
const {pool}=await import("../src/db.js");
const {hashChatRequest}=await import("../src/platform-utils.js");
after(()=>pool.end());

const userId="123e4567-e89b-42d3-a456-426614174000",key="browser-retry-key";
const body={message:"Hello",conversationId:null,provider:"auto",mode:"standard"};
const requestHash=hashChatRequest({userId,...body});
function request(){return {body,user:{id:userId},headers:{"idempotency-key":key},get:name=>name==="idempotency-key"?key:undefined};}
function response(){return {statusCode:200,status(code){this.statusCode=code;return this;},json(value){this.body=value;return this;}};}

test("chat returns the original saved response for an identical retry",async t=>{
 const saved={conversationId:"123e4567-e89b-42d3-a456-426614174001",reply:"Original answer",provider:"aether",model:"local"};
 const query=t.mock.method(pool,"query",async sql=>sql.startsWith("INSERT INTO chat_request_receipts")?{rows:[],rowCount:0}:{rows:[{request_hash:requestHash,status:"completed",response_json:saved}],rowCount:1});
 const res=response();await chat(request(),res);
 assert.equal(res.statusCode,200);assert.equal(res.body.reply,"Original answer");assert.equal(res.body.idempotentReplay,true);
 assert.equal(query.mock.callCount(),2,"A replay must not create a conversation or call a provider");
});

test("chat rejects an idempotency key reused with different content",async t=>{
 t.mock.method(console,"error",()=>{});
 t.mock.method(pool,"query",async sql=>sql.startsWith("INSERT INTO chat_request_receipts")?{rows:[],rowCount:0}:{rows:[{request_hash:"0".repeat(64),status:"completed",response_json:{reply:"old"}}],rowCount:1});
 const res=response();await chat(request(),res);
 assert.equal(res.statusCode,409);assert.equal(res.body.code,"IDEMPOTENCY_CONFLICT");
});
