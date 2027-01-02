import test,{after} from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";

let providerCalls=0;
const inferenceRequests=[];
const inference=createServer(async(req,res)=>{
 if(req.url==="/v1/chat/completions"&&req.method==="POST"){
  providerCalls++;
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  inferenceRequests.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  res.writeHead(200,{"Content-Type":"application/json"});
  res.end(JSON.stringify({choices:[{message:{content:"Local test answer"}}]}));
  return;
 }
 res.writeHead(404);res.end();
});
await new Promise(resolve=>inference.listen(0,"127.0.0.1",resolve));
const inferencePort=inference.address().port;
Object.assign(process.env,{
 NODE_ENV:"test",DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",APP_ORIGIN:"http://127.0.0.1:3000",CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64),
 AETHER_MODEL_BASE_URL:`http://127.0.0.1:${inferencePort}/v1`,AETHER_MODEL_NAME:"test-model",AETHER_MODEL_TIMEOUT_MS:"5000"
});
const {chat}=await import("../src/chat.js");
const {pool}=await import("../src/db.js");
const userId="123e4567-e89b-42d3-a456-426614174000",conversationId="123e4567-e89b-42d3-a456-426614174001",key="flow-retry-key";
const state={receipt:null,conversation:null,messages:[],usage:null};
let reservationOutputAllowance=null;

async function query(sql,params=[]){
 const text=sql.trim();
 if(text==="BEGIN"||text==="COMMIT"||text==="ROLLBACK"||text.startsWith("SELECT pg_advisory"))return {rows:[],rowCount:0};
 if(text.startsWith("INSERT INTO chat_request_receipts")){
  if(state.receipt)return {rows:[],rowCount:0};
  state.receipt={user_id:params[0],idempotency_key:params[1],request_hash:params[2],claim_token:params[3],status:"processing",response_json:null};return {rows:[state.receipt],rowCount:1};
 }
 if(text.startsWith("SELECT user_id,idempotency_key,request_hash,status,response_json"))return {rows:state.receipt?[state.receipt]:[],rowCount:state.receipt?1:0};
 if(text.startsWith("UPDATE chat_request_receipts SET status='completed'")){
  if(!state.receipt||state.receipt.status!=="processing"||state.receipt.claim_token!==params[4])return {rows:[],rowCount:0};
  state.receipt={...state.receipt,status:"completed",response_json:JSON.parse(params[3])};return {rows:[state.receipt],rowCount:1};
 }
 if(text.startsWith("UPDATE chat_request_receipts SET status='failed'")){if(state.receipt?.claim_token===params[4])state.receipt.status="failed";return {rows:[],rowCount:0};}
 if(text.startsWith("INSERT INTO conversations")){state.conversation={id:conversationId,user_id:params[0]};return {rows:[{id:conversationId}],rowCount:1};}
 if(text.startsWith("SELECT id FROM conversations"))return {rows:state.conversation?[{id:conversationId}]:[],rowCount:state.conversation?1:0};
 if(text.startsWith("SELECT role,content FROM chat_messages"))return {rows:[],rowCount:0};
 if(text.startsWith("SELECT enabled FROM knowledge_preferences"))return {rows:[{enabled:false}],rowCount:1};
 if(text.startsWith("SELECT assistant_name,personality,custom_personality,language,locale,tone FROM assistant_preferences")){
  assert.equal(params[0],userId);assert.doesNotMatch(text,/voice|timezone|briefing|notification/);
  return {rows:[{assistant_name:"Nova",personality:"concise",custom_personality:"Use clear bullet points for actionable steps.",language:"en",locale:"en-GB",tone:"calm"}],rowCount:1};
 }
 if(text.startsWith("DELETE FROM usage_events WHERE user_id"))return {rows:[],rowCount:0};
 if(text.includes("usage_budgets"))return {rows:[],rowCount:0};
 if(text.includes("count(*)::int AS requests"))return {rows:[{requests:state.usage?1:0,estimated_cost_usd:String(state.usage?.estimated_cost_usd||0)}],rowCount:1};
 if(text.includes("count(*) FILTER"))return {rows:[{requests:state.usage?.status==="completed"?1:0,in_flight:state.usage?.status==="processing"?1:0,input_tokens:state.usage?.input_tokens||0,output_tokens:state.usage?.output_tokens||0,estimated_cost_usd:String(state.usage?.status==="completed"?state.usage.estimated_cost_usd:0),reserved_cost_usd:String(state.usage?.status==="processing"?state.usage.estimated_cost_usd:0),average_latency_ms:String(state.usage?.latency_ms||0),maximum_latency_ms:String(state.usage?.latency_ms||0)}],rowCount:1};
 if(text.startsWith("INSERT INTO usage_events")){
  reservationOutputAllowance=Number(params[5]);
  state.usage={id:"123e4567-e89b-42d3-a456-426614174002",user_id:params[0],conversation_id:params[1],provider:params[2],model:params[3],status:"processing",input_tokens:params[4],output_tokens:0,estimated_output_tokens:params[5],estimated_cost_usd:params[6],latency_ms:null};return {rows:[{id:state.usage.id}],rowCount:1};
 }
 if(text.startsWith("UPDATE usage_events SET status='completed'")){
  if(!state.usage||state.usage.status!=="processing")return {rows:[],rowCount:0};
  state.usage={...state.usage,status:"completed",provider:params[1],model:params[2],input_tokens:params[3],output_tokens:params[4],estimated_output_tokens:params[5],estimated_cost_usd:params[6],latency_ms:params[7]};return {rows:[state.usage],rowCount:1};
 }
 if(text.startsWith("INSERT INTO chat_messages")){state.messages.push({conversation_id:params[0],role:params[1],content:params[2]});return {rows:[],rowCount:1};}
 if(text.startsWith("UPDATE conversations SET updated_at"))return {rows:[],rowCount:1};
 if(text.startsWith("DELETE FROM usage_events WHERE id")){state.usage=null;return {rows:[],rowCount:1};}
 if(text.startsWith("DELETE FROM conversations")){state.conversation=null;state.messages=[];return {rows:[],rowCount:1};}
 return {rows:[],rowCount:0};
}

after(async()=>{await pool.end();await new Promise(resolve=>inference.close(resolve));});

test("chat commits messages, usage, and a replayable receipt through a local provider",async t=>{
 t.mock.method(pool,"query",query);
 t.mock.method(pool,"connect",async()=>({query,release(){}}));
 const body={message:"Hello",provider:"aether",model:"test-model",mode:"standard",system:"Labs test instructions",temperature:0.2,maxTokens:512,displayTitle:"Browser supplied title"};
 const request=()=>({body,user:{id:userId,displayTitle:"Founder"},headers:{"idempotency-key":key},get:name=>name==="idempotency-key"?key:undefined});
 const response=()=>({statusCode:200,status(code){this.statusCode=code;return this;},json(value){this.body=value;return this;}});
 const first=response();await chat(request(),first);
 assert.equal(first.statusCode,200);assert.equal(first.body.reply,"Local test answer");assert.equal(state.messages.length,2);assert.equal(state.receipt.status,"completed");assert.equal(state.usage.status,"completed");assert.ok(state.usage.input_tokens>0);assert.ok(first.body.usage.averageLatencyMs>=0);
 assert.equal(inferenceRequests[0].temperature,0.2);assert.equal(inferenceRequests[0].max_tokens,512);assert.equal(reservationOutputAllowance,512);assert.ok(inferenceRequests[0].messages.some(message=>message.role==="system"&&message.content.includes("Labs test instructions")));
 const profileMessage=inferenceRequests[0].messages.find(message=>message.role==="system"&&message.content.includes("USER-PROVIDED PROFILE METADATA"));
 assert.ok(profileMessage);assert.match(profileMessage.content,/Founder/);assert.doesNotMatch(JSON.stringify(inferenceRequests[0].messages),/Browser supplied title/);
 const styleMessage=inferenceRequests[0].messages.find(message=>message.role==="system"&&message.content.includes("USER-SELECTED ASSISTANT STYLE PREFERENCES"));
 assert.ok(styleMessage);assert.match(styleMessage.content,/Nova/);assert.match(styleMessage.content,/clear bullet points/);assert.doesNotMatch(styleMessage.content,/private-voice-id|twilio/);
 const connectionMessage=inferenceRequests[0].messages.find(message=>message.role==="system"&&message.content.includes("AI PROVIDER CONNECTION AWARENESS"));
 assert.ok(connectionMessage);assert.match(connectionMessage.content,/AETHER Core/);assert.match(connectionMessage.content,/Canva is not configured on this AETHER server/);assert.match(connectionMessage.content,/Chat-host\/Arena connector sessions are separate/);
 assert.equal(first.body.connections.aiProviders.length,7); // Nemotron and Adnyeus are explicit server-managed selections.
 assert.equal(first.body.connections.canva.connected,false);
 const second=response();await chat(request(),second);
 assert.equal(second.statusCode,200);assert.equal(second.body.idempotentReplay,true);assert.equal(second.body.reply,"Local test answer");assert.equal(providerCalls,1);assert.equal(state.messages.length,2);
});
