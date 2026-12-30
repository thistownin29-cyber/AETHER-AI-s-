import test,{after} from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env,{
 NODE_ENV:"test",DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",APP_ORIGIN:"http://127.0.0.1:3000",CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64)
});
const {claimChatReceipt,completeChatReceipt,failChatReceipt,newIdempotencyKey}=await import("../src/chat-receipts.js");
const {pool}=await import("../src/db.js");
after(()=>pool.end());

const userId="123e4567-e89b-42d3-a456-426614174000",key="retry-key-123",requestHash="a".repeat(64);

test("new idempotency keys are generated only when no key is supplied",()=>{
 assert.match(newIdempotencyKey(undefined),/^[0-9a-f-]{36}$/);
 assert.equal(newIdempotencyKey(" retry-key-123 "),key);
 assert.throws(()=>newIdempotencyKey("bad key"),error=>error.code==="IDEMPOTENCY_KEY_INVALID");
});

test("a completed receipt replays its saved response",async()=>{
 const response={conversationId:"conversation-1",reply:"saved answer"};
 const db={query:async sql=>sql.startsWith("INSERT INTO chat_request_receipts")?{rows:[],rowCount:0}:{rows:[{request_hash:requestHash,status:"completed",response_json:response}],rowCount:1}};
 const result=await claimChatReceipt({userId,key,requestHash},db);
 assert.equal(result.action,"replay");assert.deepEqual(result.response,response);
});

test("a key cannot be reused for a different request",async()=>{
 const db={query:async sql=>sql.startsWith("INSERT INTO chat_request_receipts")?{rows:[],rowCount:0}:{rows:[{request_hash:"b".repeat(64),status:"completed",response_json:{reply:"old"}}],rowCount:1}};
 await assert.rejects(claimChatReceipt({userId,key,requestHash},db),error=>error.code==="IDEMPOTENCY_CONFLICT");
});

test("a failed receipt can be claimed for a retry",async()=>{
 let receipt={request_hash:requestHash,status:"failed",claim_token:"old-claim",response_json:null};
 const db={query:async(sql,params=[])=>{
  if(sql.startsWith("INSERT INTO chat_request_receipts"))return {rows:[],rowCount:0};
  if(sql.startsWith("SELECT user_id"))return {rows:[receipt],rowCount:1};
  if(sql.startsWith("UPDATE chat_request_receipts SET status='processing'")){
   if(receipt.status!=="failed")return {rows:[],rowCount:0};
   receipt={...receipt,status:"processing",claim_token:params[3]};return {rows:[{}],rowCount:1};
  }
  return {rows:[],rowCount:0};
 }};
 const claimed=await claimChatReceipt({userId,key,requestHash},db);
 assert.equal(claimed.action,"process");assert.equal(receipt.status,"processing");assert.equal(claimed.claimToken,receipt.claim_token);
});

test("a stale lease claim cannot complete or fail a newer retry",async()=>{
 let receipt={request_hash:requestHash,status:"processing",claim_token:"old-claim",response_json:null};
 const db={query:async(sql,params=[])=>{
  if(sql.startsWith("INSERT INTO chat_request_receipts"))return {rows:[],rowCount:0};
  if(sql.startsWith("SELECT user_id"))return {rows:[receipt],rowCount:1};
  if(sql.startsWith("UPDATE chat_request_receipts SET claim_token=$4")){receipt={...receipt,claim_token:params[3]};return {rows:[{}],rowCount:1};}
  if(sql.startsWith("UPDATE chat_request_receipts SET status='completed'")){
   if(params[4]!==receipt.claim_token||receipt.status!=="processing")return {rows:[],rowCount:0};
   receipt={...receipt,status:"completed"};return {rows:[{}],rowCount:1};
  }
  if(sql.startsWith("UPDATE chat_request_receipts SET status='failed'")){
   if(params[4]===receipt.claim_token)receipt={...receipt,status:"failed"};
   return {rows:[],rowCount:0};
  }
  return {rows:[],rowCount:0};
 }};
 const claimed=await claimChatReceipt({userId,key,requestHash},db);
 assert.equal(claimed.action,"process");assert.notEqual(claimed.claimToken,"old-claim");
 await assert.rejects(completeChatReceipt({userId,key,requestHash,claimToken:"old-claim",response:{reply:"stale"}},db),error=>error.code==="IDEMPOTENCY_RECEIPT_EXPIRED");
 await failChatReceipt({userId,key,requestHash,claimToken:"old-claim"},db);
 assert.equal(receipt.status,"processing");
 await completeChatReceipt({userId,key,requestHash,claimToken:claimed.claimToken,response:{reply:"new"}},db);
 assert.equal(receipt.status,"completed");
});

test("an active receipt does not start a duplicate model request",async()=>{
 const db={query:async sql=>{
  if(sql.startsWith("INSERT INTO chat_request_receipts"))return {rows:[],rowCount:0};
  if(sql.startsWith("SELECT user_id"))return {rows:[{request_hash:requestHash,status:"processing"}],rowCount:1};
  return {rows:[],rowCount:0};
 }};
 await assert.rejects(claimChatReceipt({userId,key,requestHash},db),error=>error.code==="IDEMPOTENCY_IN_PROGRESS");
});
