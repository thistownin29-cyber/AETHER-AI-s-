import test,{after} from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env,{
 NODE_ENV:"test",DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",APP_ORIGIN:"http://127.0.0.1:3000",CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64),
 CANVA_CLIENT_ID:"",CANVA_CLIENT_SECRET:"",CANVA_REDIRECT_URI:""
});
const {pool}=await import("../src/db.js");
const {providerInfo}=await import("../src/providers.js");
const {getAIProviderSnapshot,formatProviderContext,buildConnectedContextMessage}=await import("../src/connected-context.js");
after(()=>pool.end());

const userId="123e4567-e89b-42d3-a456-426614174011";

test("provider context distinguishes saved connections from live health checks",()=>{
 const providers=providerInfo.map(provider=>({...provider,connected:provider.id==="openai",configured:provider.id==="openai"||provider.id==="aether",status:provider.id==="openai"?"saved_connection":provider.id==="aether"?"configured_not_probed":"not_connected",defaultModel:provider.defaultModel}));
 const content=formatProviderContext(providers,"auto");
 assert.match(content,/AETHER Core/);
 assert.match(content,/OpenAI/);
 assert.match(content,/Auto requests AETHER Core only/);
 assert.match(content,/live health not checked|live reachability not checked/);
 assert.match(content,/Only the provider selected for this request receives this context/);
 const invalid=formatProviderContext(providers,"not-a-provider","not a valid model");
 assert.match(invalid,/Explicitly requested not-a-provider/);
 assert.match(invalid,/Model: task-based default/);
 assert.doesNotMatch(invalid,/Auto requests AETHER Core only/);
});

test("provider snapshot is account-scoped and preserves revoked permission state",async t=>{
 const query=t.mock.method(pool,"query",async(sql,params)=>{
  assert.equal(params[0],userId);
  return {rows:[{provider:"openai",has_key:true,consented:false}],rowCount:1};
 });
 const providers=await getAIProviderSnapshot(userId);
 const openai=providers.find(provider=>provider.id==="openai");
 assert.equal(openai.hasKey,true);
 assert.equal(openai.connected,false);
 assert.equal(openai.status,"permission_required");
 assert.equal(query.mock.callCount(),1);
});

test("connected context includes host boundary and never trusts browser-supplied connection claims",async t=>{
 t.mock.method(pool,"query",async()=>({rows:[],rowCount:0}));
 const result=await buildConnectedContextMessage({userId,requestedProvider:"auto"});
 assert.match(result.message.content,/Chat-host\/Arena connector sessions are separate/);
 assert.match(result.message.content,/Canva is not configured on this AETHER server/);
 assert.match(result.message.content,/Never claim a connection/);
 assert.equal(result.summary.canva.connected,false);
 assert.equal(result.summary.hostConnector.availableToServer,false);
 assert.doesNotMatch(result.message.content,/api[_-]?key\s*[:=]\s*\S+/i);
});
