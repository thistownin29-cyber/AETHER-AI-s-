import test,{after} from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env,{
 NODE_ENV:"test",
 DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",
 JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",
 APP_ORIGIN:"http://127.0.0.1:3000",
 CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64)
});
const {chat}=await import("../src/chat.js");
const {pool}=await import("../src/db.js");
after(()=>pool.end());

function mockResponse(){
 return {
  statusCode:200,
  body:undefined,
  status(code){this.statusCode=code;return this;},
  json(body){this.body=body;return this;}
 };
}

function request(model){
 return {body:{message:"Hello",provider:"aether",model},user:{id:"test-user"}};
}

test("chat passes Cloudflare model IDs beyond request validation",async t=>{
 t.mock.method(console,"error",()=>{});
 t.mock.method(pool,"query",async sql=>{
  if(sql.startsWith("INSERT INTO conversations"))return {rows:[{id:"123e4567-e89b-42d3-a456-426614174000"}],rowCount:1};
  if(sql.startsWith("INSERT INTO chat_request_receipts"))return {rows:[{user_id:"test-user"}],rowCount:1};
  if(sql.startsWith("SELECT enabled FROM knowledge_preferences"))return {rows:[{enabled:false}],rowCount:1};
  return {rows:[],rowCount:0};
 });
 t.mock.method(pool,"connect",async()=>({
  async query(sql){
   if(sql.includes("count(*)::int AS requests"))return {rows:[{requests:0,estimated_cost_usd:"0"}],rowCount:1};
   if(sql.startsWith("INSERT INTO usage_events"))return {rows:[{id:"123e4567-e89b-42d3-a456-426614174001",created_at:new Date()}],rowCount:1};
   return {rows:[],rowCount:0};
  },
  release(){}
 }));
 const res=mockResponse();
 await chat(request("@cf/google/gemma-4-26b-a4b-it"),res);
 assert.equal(res.statusCode,409);
 assert.equal(res.body.code,"AETHER_CORE_NOT_CONFIGURED");
 assert.notEqual(res.body.error,"Invalid model identifier.");
});

test("chat rejects invalid Labs generation controls before database access",async t=>{
 const query=t.mock.method(pool,"query",async()=>({rows:[],rowCount:0}));
 for(const [field,value,message] of [["system","x".repeat(2001),/System instructions/],["temperature",3,/Creativity/],["maxTokens",0,/Response length/]]){
  const res=mockResponse();await chat({body:{message:"Hello",[field]:value},user:{id:"test-user"}},res);assert.equal(res.statusCode,400);assert.match(res.body.error,message);
 }
 assert.equal(query.mock.callCount(),0);
});

test("chat still rejects malformed model IDs before database access",async t=>{
 const query=t.mock.method(pool,"query",async()=>({rows:[],rowCount:0}));
 const res=mockResponse();
 await chat(request("bad model"),res);
 assert.equal(res.statusCode,400);
 assert.deepEqual(res.body,{error:"Invalid model identifier."});
 assert.equal(query.mock.callCount(),0);
});
