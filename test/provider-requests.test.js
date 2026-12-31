import test,{after} from "node:test";
import assert from "node:assert/strict";

// The provider module reads deployment configuration at import time. Use only
// test values; requestProvider itself is exercised with mocked HTTP responses.
Object.assign(process.env,{
 NODE_ENV:"test",
 DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",
 JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",
 APP_ORIGIN:"http://127.0.0.1:3000",
 CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64)
});
const {requestProvider,verifyProviderKey}=await import("../src/providers.js");
const {pool}=await import("../src/db.js");
after(()=>pool.end());

const messages=[
 {role:"system",content:"Be concise."},
 {role:"user",content:"Hello"}
];

function mockFetch(t,response){
 const calls=[];
 t.mock.method(globalThis,"fetch",async(url,options={})=>{
  calls.push({url:String(url),options});
  return typeof response==="function"?response(url,options):response;
 });
 return calls;
}

function jsonResponse(body,status=200){
 return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
}

test("OpenAI Responses requests preserve context and parse output text",async t=>{
 const calls=mockFetch(t,jsonResponse({output:[{type:"message",content:[{type:"output_text",text:"OpenAI reply"}]}]}));
 const text=await requestProvider("openai","test-openai-key","gpt-test",messages);
 assert.equal(text,"OpenAI reply");
 assert.equal(calls[0].url,"https://api.openai.com/v1/responses");
 assert.equal(calls[0].options.headers.Authorization,"Bearer test-openai-key");
 assert.equal(calls[0].options.redirect,"error");
 const body=JSON.parse(calls[0].options.body);
 assert.equal(body.model,"gpt-test");
 assert.equal(body.instructions,"Be concise.");
 assert.deepEqual(body.input,[{role:"user",content:"Hello"}]);
});

test("Anthropic requests use the required version header and parse text blocks",async t=>{
 const calls=mockFetch(t,jsonResponse({content:[{type:"text",text:"Claude reply"}]}));
 const text=await requestProvider("anthropic","test-claude-key","claude-test",messages);
 assert.equal(text,"Claude reply");
 assert.equal(calls[0].url,"https://api.anthropic.com/v1/messages");
 assert.equal(calls[0].options.headers["x-api-key"],"test-claude-key");
 assert.equal(calls[0].options.headers["anthropic-version"],"2023-06-01");
 const body=JSON.parse(calls[0].options.body);
 assert.equal(body.system,"Be concise.");
 assert.deepEqual(body.messages,[{role:"user",content:"Hello"}]);
});

test("Gemini requests use system instructions and parse candidate text",async t=>{
 const calls=mockFetch(t,jsonResponse({candidates:[{content:{parts:[{text:"Gemini reply"}]}}]}));
 const text=await requestProvider("gemini","test-gemini-key","gemini-test",messages);
 assert.equal(text,"Gemini reply");
 assert.match(calls[0].url,/gemini-test:generateContent$/);
 assert.equal(calls[0].options.headers["x-goog-api-key"],"test-gemini-key");
 const body=JSON.parse(calls[0].options.body);
 assert.deepEqual(body.systemInstruction,{parts:[{text:"Be concise."}]});
 assert.deepEqual(body.contents,[{role:"user",parts:[{text:"Hello"}]}]);
});

test("OpenRouter requests use chat completions and parse message content",async t=>{
 const calls=mockFetch(t,jsonResponse({choices:[{message:{content:"OpenRouter reply"}}]}));
 const text=await requestProvider("openrouter","test-openrouter-key","openai/gpt-test",messages);
 assert.equal(text,"OpenRouter reply");
 assert.equal(calls[0].url,"https://openrouter.ai/api/v1/chat/completions");
 assert.equal(calls[0].options.headers.Authorization,"Bearer test-openrouter-key");
 const body=JSON.parse(calls[0].options.body);
 assert.equal(body.model,"openai/gpt-test");
 assert.deepEqual(body.messages,messages);
});

test("upstream provider authentication failures do not masquerade as AETHER session failures",async t=>{
 mockFetch(t,jsonResponse({error:{message:"invalid key"}},401));
 await assert.rejects(
  requestProvider("openai","test-openai-key","gpt-test",messages),
  error=>{
   assert.equal(error.status,502);
   assert.equal(error.code,"PROVIDER_AUTH_FAILED");
   assert.match(error.message,/Reconnect a valid key/);
   return true;
  }
 );
});

test("provider billing failures remain actionable",async t=>{
 mockFetch(t,jsonResponse({error:{message:"insufficient_quota"}},402));
 await assert.rejects(
  requestProvider("openai","test-openai-key","gpt-test",messages),
  error=>error.status===402&&error.code==="PROVIDER_BILLING_EXHAUSTED"
 );
});

test("an HTTP 402 billing status remains actionable without an upstream message",async t=>{
 mockFetch(t,jsonResponse({error:{}},402));
 await assert.rejects(
  requestProvider("openai","test-openai-key","gpt-test",messages),
  error=>error.status===402&&error.code==="PROVIDER_BILLING_EXHAUSTED"
 );
});

test("provider request rate limits carry a recovery code",async t=>{
 mockFetch(t,jsonResponse({error:{message:"slow down"}},429));
 await assert.rejects(
  requestProvider("openai","test-openai-key","gpt-test",messages),
  error=>error.status===429&&error.code==="PROVIDER_RATE_LIMITED"
 );
});

test("provider verification identifies billing quota exhaustion without exposing upstream secrets",async t=>{
 mockFetch(t,jsonResponse({error:{message:"insufficient_quota"}},402));
 await assert.rejects(
  verifyProviderKey("openai","test-openai-key"),
  error=>error.status===402&&error.code==="PROVIDER_BILLING_EXHAUSTED"&&/billing or usage quota/.test(error.message)
 );
});

test("provider verification identifies rate limits separately from invalid keys",async t=>{
 mockFetch(t,jsonResponse({error:{message:"slow down"}},429));
 await assert.rejects(
  verifyProviderKey("openai","test-openai-key"),
  error=>error.status===429&&error.code==="PROVIDER_RATE_LIMITED"
 );
});

test("provider verification rejects unsupported providers before any network request",async t=>{
 const calls=mockFetch(t,jsonResponse({}));
 await assert.rejects(verifyProviderKey("unknown","test-key"),error=>error.status===400);
 assert.equal(calls.length,0);
});

test("unsupported providers are rejected before any network request",async t=>{
 const calls=mockFetch(t,jsonResponse({}));
 await assert.rejects(requestProvider("unknown","test-key","model",messages),error=>error.status===400);
 assert.equal(calls.length,0);
});

test("empty provider output is rejected instead of being saved as a successful answer",async t=>{
 mockFetch(t,jsonResponse({output:[]}));
 await assert.rejects(
  requestProvider("openai","test-openai-key","gpt-test",messages),
  error=>error.status===502&&/empty response/.test(error.message)
 );
});

test("OpenRouter structured text parts are normalized into a reply string",async t=>{
 mockFetch(t,jsonResponse({choices:[{message:{content:[{type:"text",text:"First part"},{type:"text",text:"Second part"}]}}]}));
 const text=await requestProvider("openrouter","test-openrouter-key","openai/gpt-test",messages);
 assert.equal(text,"First part\nSecond part");
});

test("malformed successful provider payloads become safe response errors",async t=>{
 mockFetch(t,jsonResponse({output:{unexpected:true}}));
 await assert.rejects(
  requestProvider("openai","test-openai-key","gpt-test",messages),
  error=>error.status===502&&error.code==="PROVIDER_RESPONSE_INVALID"
 );
});

test("generic upstream errors do not expose upstream details or secrets",async t=>{
 mockFetch(t,jsonResponse({error:{message:"private upstream secret: sk-test-secret"}},500));
 await assert.rejects(
  requestProvider("openai","test-openai-key","gpt-test",messages),
  error=>{
   assert.equal(error.status,502);
   assert.equal(error.code,"PROVIDER_UPSTREAM_ERROR");
   assert.doesNotMatch(error.message,/private upstream secret|sk-test-secret/);
   assert.match(error.message,/HTTP 500/);
   return true;
  }
 );
});

test("provider transport failures are retryable and do not leak network details",async t=>{
 mockFetch(t,()=>{throw new Error("private socket detail");});
 await assert.rejects(
  requestProvider("openai","test-openai-key","gpt-test",messages),
  error=>{
   assert.equal(error.status,502);
   assert.equal(error.code,"PROVIDER_UNAVAILABLE");
   assert.doesNotMatch(error.message,/private socket detail/);
   return true;
  }
 );
});
