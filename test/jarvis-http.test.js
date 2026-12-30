import test,{after} from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env,{
 NODE_ENV:"test",
 DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",
 JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",
 APP_ORIGIN:"http://127.0.0.1:3000",
 CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64),
 JARVIS_SCHEDULER_ENABLED:"false",
 TWILIO_ACCOUNT_SID:"AC"+"0".repeat(32),
 TWILIO_API_KEY_SID:"SK"+"0".repeat(32),
 TWILIO_API_KEY_SECRET:"test-only-twilio-secret",
 TWILIO_VERIFY_SERVICE_SID:"VA"+"0".repeat(32),
 TWILIO_CALLER_ID:"+14155552671"
});
const {twilioPost,twilioVerifyPost}=await import("../src/jarvis.js");
const {pool}=await import("../src/db.js");
after(()=>pool.end());

function mockTwilio(t){
 const calls=[];
 t.mock.method(globalThis,"fetch",async(url,options={})=>{
  calls.push({url:String(url),options});
  return new Response(JSON.stringify({sid:"test-call"}),{status:200,headers:{"Content-Type":"application/json"}});
 });
 return calls;
}

test("Twilio calls reject redirects before credentials can be forwarded",async t=>{
 const calls=mockTwilio(t);
 const result=await twilioPost("Calls.json",{To:"+14155552671",From:"+14155552671",Twiml:"<Response/>"});
 assert.equal(result.sid,"test-call");
 assert.equal(calls.length,1);
 assert.equal(calls[0].options.redirect,"error");
 assert.equal(calls[0].options.method,"POST");
});

test("Twilio verification rejects redirects and preserves form encoding",async t=>{
 const calls=mockTwilio(t);
 await twilioVerifyPost("Services/test/VerificationCheck",{To:"+14155552671",Code:"1234"});
 assert.equal(calls.length,1);
 assert.equal(calls[0].options.redirect,"error");
 assert.equal(calls[0].options.body.get("Code"),"1234");
 assert.equal(calls[0].options.headers["Content-Type"],"application/x-www-form-urlencoded");
});
