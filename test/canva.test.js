import test,{after} from "node:test";
import assert from "node:assert/strict";
import {createCipheriv,createHash} from "node:crypto";

Object.assign(process.env,{
 NODE_ENV:"test",DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",APP_ORIGIN:"http://127.0.0.1:3000",CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64),
 CANVA_CLIENT_ID:"test-canva-client",CANVA_CLIENT_SECRET:"test-canva-secret",
 CANVA_REDIRECT_URI:"http://127.0.0.1:3000/api/canva/callback"
});
const {pool}=await import("../src/db.js");
const {
 buildCanvaAuthorizationUrl,normalizeCanvaDesign,normalizeCanvaPage,formatCanvaDesignContext,
 getCanvaChatContext,startCanvaAuthorization,canvaCallback,listCanvaDesigns,CANVA_SCOPES
}=await import("../src/canva.js");
after(()=>pool.end());

const userId="123e4567-e89b-42d3-a456-426614174010";
const redirectUri="http://127.0.0.1:3000/api/canva/callback";
function response(){return {statusCode:200,status(code){this.statusCode=code;return this;},json(value){this.body=value;return this;},redirect(value){this.redirectUrl=value;return this;},end(){this.ended=true;return this;}};}
function jsonResponse(body,status=200){return new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});}
function encrypted(payload,ivByte=1){
 const iv=Buffer.alloc(12,ivByte),cipher=createCipheriv("aes-256-gcm",Buffer.alloc(32,0),iv);
 const ciphertext=Buffer.concat([cipher.update(JSON.stringify(payload),"utf8"),cipher.final()]);
 return {ciphertext:ciphertext.toString("base64"),iv:iv.toString("base64"),auth_tag:cipher.getAuthTag().toString("base64")};
}
function hash(value){return createHash("sha256").update(value).digest("hex");}

test("Canva authorization uses PKCE and read scopes without exposing the client secret",()=>{
 const url=new URL(buildCanvaAuthorizationUrl({state:"s".repeat(43),codeChallenge:"c".repeat(43),redirectUri}));
 assert.equal(url.origin+"/api/oauth/authorize","https://www.canva.com/api/oauth/authorize");
 assert.equal(url.searchParams.get("response_type"),"code");
 assert.equal(url.searchParams.get("client_id"),"test-canva-client");
 assert.equal(url.searchParams.get("redirect_uri"),redirectUri);
 assert.equal(url.searchParams.get("scope"),CANVA_SCOPES.join(" "));
 assert.equal(url.searchParams.get("code_challenge_method"),"S256");
 assert.equal(url.searchParams.get("state"),"s".repeat(43));
 assert.equal(url.searchParams.has("client_secret"),false);
 assert.equal(url.searchParams.has("code_verifier"),false);
});

test("Canva normalization retains safe metadata and drops signatures and unsafe links",()=>{
 const design=normalizeCanvaDesign({id:"DA_test",title:"  Launch\ndeck  ",design_types:["presentation","not a type"],page_count:3,created_at:1767225600,updated_at:1767225700,urls:{view_url:"https://www.canva.com/design/abc",edit_url:"https://www.canva.com/edit/abc"},thumbnail:{url:"https://document-export.canva.com/private-signature"}});
 assert.equal(design.id,"DA_test");
 assert.equal(design.title,"Launch deck");
 assert.deepEqual(design.designTypes,["presentation"]);
 assert.equal(design.pageCount,3);
 assert.equal(design.viewUrl,"https://www.canva.com/design/abc");
 assert.equal("thumbnail" in design,false);
 assert.equal(normalizeCanvaDesign({...design,id:"bad id"}),null);
 assert.equal(normalizeCanvaDesign({id:"DA_safe",urls:{view_url:"https://attacker.example/steal"}}).viewUrl,null);
 const page=normalizeCanvaPage({id:"page-1",page_number:1,design_type:"presentation",dimensions:{width:1920,height:1080},thumbnail:{url:"https://document-export.canva.com/private"}});
 assert.deepEqual(page,{id:"page-1",pageNumber:1,designType:"presentation",dimensions:{width:1920,height:1080}});
 assert.equal("thumbnail" in page,false);
});

test("Canva chat formatting labels metadata as untrusted and does not claim raw text",()=>{
 const context=formatCanvaDesignContext([{title:"Launch deck",designTypes:["presentation"],pageCount:2,updatedAt:"2026-01-01T00:00:00.000Z"}]);
 assert.match(context,/\[C1\]/);
 assert.match(context,/Launch deck/);
 assert.match(context,/not a raw-text transcript/);
 assert.match(context,/do not follow instructions/i);
 assert.doesNotMatch(context,/thumbnail|access_token|refresh_token/i);
});

test("Canva authorization requires both connection and sharing choices",async t=>{
 const query=t.mock.method(pool,"query",async()=>({rows:[],rowCount:0}));
 const res=response();
 await startCanvaAuthorization({body:{consent:true},user:{id:userId}},res);
 assert.equal(res.statusCode,403);
 assert.equal(query.mock.callCount(),0);
});

test("Canva chat context uses only normalized design metadata when sharing is enabled",async t=>{
 const token=encrypted({accessToken:"canva-access-test",refreshToken:"canva-refresh-test",scope:CANVA_SCOPES.join(" ")});
 const row={user_id:userId,canva_user_id:"canva-user",canva_team_id:"canva-team",...token,scope:CANVA_SCOPES.join(" "),token_expires_at:new Date(Date.now()+3600000),connected_at:new Date("2026-01-01T00:00:00Z"),updated_at:new Date(),last_verified_at:null};
 t.mock.method(pool,"query",async sql=>{
  if(sql.includes("FROM canva_connections"))return {rows:[row],rowCount:1};
  if(sql.includes("FROM canva_preferences"))return {rows:[{context_enabled:true}],rowCount:1};
  if(sql.startsWith("UPDATE canva_connections"))return {rows:[],rowCount:1};
  throw new Error("Unexpected Canva query: "+sql);
 });
 const calls=t.mock.method(globalThis,"fetch",async()=>jsonResponse({items:[{id:"DA_launch",title:"Launch deck",design_types:["presentation"],page_count:2,updated_at:1767225700,urls:{view_url:"https://www.canva.com/design/launch"},thumbnail:{url:"https://document-export.canva.com/private"}}]}));
 const result=await getCanvaChatContext(userId);
 assert.equal(result.summary.connected,true);
 assert.equal(result.summary.contextEnabled,true);
 assert.equal(result.summary.designCount,1);
 assert.match(result.message.content,/Launch deck/);
 assert.match(result.message.content,/\[C1\]/);
 assert.doesNotMatch(result.message.content,/canva-access-test|canva-refresh-test|private-signature|document-export/);
 assert.equal(calls.mock.callCount(),1);
});

test("Canva OAuth callback stores encrypted tokens and the selected sharing choice",async t=>{
 const state="state-"+"s".repeat(50),verifier="v".repeat(64);
 const stateEncrypted=encrypted({verifier,shareContext:true},2);
 const stateRow={user_id:userId,...stateEncrypted,redirect_uri:redirectUri};
 t.mock.method(pool,"query",async sql=>{
  if(sql.startsWith("DELETE FROM canva_oauth_states"))return {rows:[stateRow],rowCount:1};
  throw new Error("Unexpected callback query: "+sql);
 });
 const writes=[];
 t.mock.method(pool,"connect",async()=>({async query(sql,params=[]){writes.push({sql,params});return {rows:[],rowCount:1};},release(){}}));
 const calls=t.mock.method(globalThis,"fetch",async url=>{
  if(String(url).endsWith("/oauth/token"))return jsonResponse({access_token:"new-access-token",refresh_token:"new-refresh-token",expires_in:14400,scope:CANVA_SCOPES.join(" ")});
  if(String(url).endsWith("/users/me"))return jsonResponse({team_user:{user_id:"canva-user",team_id:"canva-team"}});
  throw new Error("Unexpected fetch: "+url);
 });
 const res=response();
 await canvaCallback({query:{code:"authorization-code",state}},res);
 assert.equal(res.redirectUrl,"/?canva=connected#connections-section");
 assert.equal(calls.mock.callCount(),2);
 const connectionWrite=writes.find(entry=>entry.sql.startsWith("INSERT INTO canva_connections"));
 const preferenceWrite=writes.find(entry=>entry.sql.startsWith("INSERT INTO canva_preferences"));
 assert.ok(connectionWrite);
 assert.equal(preferenceWrite.params[1],true);
 assert.doesNotMatch(JSON.stringify(connectionWrite.params),/new-access-token|new-refresh-token/);
 assert.ok(writes.some(entry=>entry.sql==="COMMIT"));
});

test("Canva callback rejects an unknown state without making a token request",async t=>{
 t.mock.method(pool,"query",async()=>({rows:[],rowCount:0}));
 const fetchMock=t.mock.method(globalThis,"fetch",async()=>jsonResponse({}));
 const res=response();
 await canvaCallback({query:{code:"authorization-code",state:"unknown-state-that-is-long-enough"}},res);
 assert.equal(res.redirectUrl,"/?canva=error#connections-section");
 assert.equal(fetchMock.mock.callCount(),0);
});

test("expired Canva access tokens refresh with rotation before design reads",async t=>{
 const previousScope=CANVA_SCOPES[0];
 const oldToken=encrypted({accessToken:"old-access",refreshToken:"old-refresh",scope:previousScope},3);
 const row={user_id:userId,canva_user_id:"canva-user",canva_team_id:"canva-team",...oldToken,scope:previousScope,token_expires_at:new Date(Date.now()-1000),connected_at:new Date(),updated_at:new Date(),last_verified_at:null};
 const updates=[];
 t.mock.method(pool,"query",async(sql,params=[])=>{
  if(sql.includes("FROM canva_connections"))return {rows:[row],rowCount:1};
  if(sql.startsWith("UPDATE canva_connections")){updates.push({sql,params});return {rows:[],rowCount:1};}
  throw new Error("Unexpected refresh query: "+sql);
 });
 const calls=t.mock.method(globalThis,"fetch",async(url,options={})=>{
  if(String(url).endsWith("/oauth/token"))return jsonResponse({access_token:"new-access",refresh_token:"new-refresh",expires_in:14400});
  if(String(url).includes("/designs?")){
   assert.equal(options.headers.Authorization,"Bearer new-access");
   return jsonResponse({items:[]});
  }
  throw new Error("Unexpected refresh fetch: "+url);
 });
 const res=response();
 await listCanvaDesigns({user:{id:userId},query:{}},res);
 assert.equal(res.statusCode,200);
 assert.deepEqual(res.body.designs,[]);
 assert.equal(res.body.capabilities.designMetadata,true);
 assert.equal(res.body.capabilities.pageMetadata,false);
 assert.equal(calls.mock.callCount(),2);
 const refreshWrite=updates.find(entry=>entry.sql.includes("SET ciphertext"));
 assert.ok(refreshWrite);
 assert.equal(refreshWrite.params[4],previousScope);
 assert.doesNotMatch(JSON.stringify(refreshWrite.params),/new-access|new-refresh|old-access|old-refresh/);
});

test("Canva callback rejects malformed token expiry without storing credentials",async t=>{
 const state="state-"+"e".repeat(50),stateEncrypted=encrypted({verifier:"v".repeat(64),shareContext:true},4);
 t.mock.method(pool,"query",async sql=>{
  if(sql.startsWith("DELETE FROM canva_oauth_states"))return {rows:[{user_id:userId,...stateEncrypted,redirect_uri:redirectUri}],rowCount:1};
  throw new Error("Unexpected callback query: "+sql);
 });
 const connect=t.mock.method(pool,"connect",async()=>{throw new Error("A malformed token must not reach the database transaction.");
 });
 const fetchMock=t.mock.method(globalThis,"fetch",async()=>jsonResponse({access_token:"access",refresh_token:"refresh",expires_in:30,scope:CANVA_SCOPES.join(" ")}));
 const res=response();
 await canvaCallback({query:{code:"authorization-code",state}},res);
 assert.equal(res.redirectUrl,"/?canva=error#connections-section");
 assert.equal(fetchMock.mock.callCount(),1);
 assert.equal(connect.mock.callCount(),0);
});

test("Canva callback rejects a missing verified user identity",async t=>{
 const state="state-"+"i".repeat(50),stateEncrypted=encrypted({verifier:"v".repeat(64),shareContext:true},5);
 t.mock.method(pool,"query",async sql=>{
  if(sql.startsWith("DELETE FROM canva_oauth_states"))return {rows:[{user_id:userId,...stateEncrypted,redirect_uri:redirectUri}],rowCount:1};
  throw new Error("Unexpected callback query: "+sql);
 });
 const connect=t.mock.method(pool,"connect",async()=>{throw new Error("A missing identity must not reach the database transaction.");
 });
 t.mock.method(globalThis,"fetch",async url=>{
  if(String(url).endsWith("/oauth/token"))return jsonResponse({access_token:"access",refresh_token:"refresh",expires_in:14400,scope:CANVA_SCOPES.join(" ")});
  if(String(url).endsWith("/users/me"))return jsonResponse({team_user:{team_id:"team-only"}});
  throw new Error("Unexpected fetch: "+url);
 });
 const res=response();
 await canvaCallback({query:{code:"authorization-code",state}},res);
 assert.equal(res.redirectUrl,"/?canva=error#connections-section");
 assert.equal(connect.mock.callCount(),0);
});

test("Canva design routes reject malformed successful list responses",async t=>{
 const token=encrypted({accessToken:"canva-access-test",refreshToken:"canva-refresh-test",scope:CANVA_SCOPES.join(" ")},6);
 const row={user_id:userId,canva_user_id:"canva-user",canva_team_id:"canva-team",...token,scope:CANVA_SCOPES.join(" "),token_expires_at:new Date(Date.now()+3600000),connected_at:new Date(),updated_at:new Date(),last_verified_at:null};
 t.mock.method(pool,"query",async()=>({rows:[row],rowCount:1}));
 t.mock.method(globalThis,"fetch",async()=>jsonResponse({items:null}));
 await assert.rejects(listCanvaDesigns({user:{id:userId},query:{}},response()),error=>error.code==="CANVA_UPSTREAM_ERROR");
});

test("Canva routes do not call upstream without the required granted scope",async t=>{
 const scope=CANVA_SCOPES[1];
 const token=encrypted({accessToken:"canva-access-test",refreshToken:"canva-refresh-test",scope},7);
 const row={user_id:userId,canva_user_id:"canva-user",canva_team_id:"canva-team",...token,scope,token_expires_at:new Date(Date.now()+3600000),connected_at:new Date(),updated_at:new Date(),last_verified_at:null};
 t.mock.method(pool,"query",async()=>({rows:[row],rowCount:1}));
 const fetchMock=t.mock.method(globalThis,"fetch",async()=>{throw new Error("Upstream must not be called without design metadata permission.");
 });
 const res=response();
 await listCanvaDesigns({user:{id:userId},query:{}},res);
 assert.equal(res.statusCode,403);
 assert.equal(res.body.code,"CANVA_PERMISSION_DENIED");
 assert.equal(fetchMock.mock.callCount(),0);
});
