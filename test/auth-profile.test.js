import test,{after} from "node:test";
import assert from "node:assert/strict";
import {SignJWT} from "jose";

Object.assign(process.env,{
 NODE_ENV:"test",DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",APP_ORIGIN:"http://127.0.0.1:3000",CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64),
 RECOVERY_EMAIL_API_KEY:"",RECOVERY_EMAIL_FROM:""
});
const {pool}=await import("../src/db.js");
const {config}=await import("../src/config.js");
const {authenticate,me,register,updateProfile}=await import("../src/auth.js");
after(()=>pool.end());

const userId="123e4567-e89b-42d3-a456-426614174000";
function response(){return {statusCode:200,status(code){this.statusCode=code;return this;},json(value){this.body=value;return this;},cookie(){return this;}};}
function profileRequest(body,user={id:userId,role:"user",emailVerified:false}){return {body,user};}

test("registration initializes Founder on the new account",async t=>{
 let insert;
 t.mock.method(pool,"connect",async()=>({async query(sql,params=[]){
  if(sql.startsWith("INSERT INTO users")){
   insert=params;
   return {rows:[{id:userId,email:params[0],display_title:params[2],created_at:new Date()}],rowCount:1};
  }
  return {rows:[],rowCount:0};
 },release(){}}));
 const res=response();
 await register({validated:{email:"person@example.com",password:"a-secure-test-password"},get:()=>undefined,ip:"127.0.0.1"},res);
 assert.equal(res.statusCode,201);
 assert.equal(insert[2],"Founder");
 assert.equal(res.body.user.displayTitle,"Founder");
 assert.equal(typeof res.body.accessToken,"string");
});

test("profile updates trim and persist the title for the authenticated account",async t=>{
 let update;
 t.mock.method(pool,"query",async(sql,params=[])=>{
  if(!sql.startsWith("UPDATE users SET display_title"))throw new Error("Unexpected query: "+sql);
  update={sql,params};
  return {rows:[{id:userId,email:"person@example.com",created_at:new Date("2026-01-01T00:00:00Z"),display_title:params[0],email_verified_at:null}],rowCount:1};
 });
 const res=response();
 await updateProfile(profileRequest({displayTitle:"  Founder  "}),res);
 assert.equal(res.statusCode,200);
 assert.equal(update.params[0],"Founder");
 assert.equal(update.params[1],userId);
 assert.match(update.sql,/WHERE id=\$2/);
 assert.equal(res.body.user.displayTitle,"Founder");
 assert.equal(res.body.user.role,"user");
});

test("profile updates reject invalid titles and attempt to change roles",async t=>{
 const query=t.mock.method(pool,"query",async()=>({rows:[],rowCount:0}));
 for(const body of [{displayTitle:""},{displayTitle:"x".repeat(81)},{displayTitle:"Founder\nCEO"},{displayTitle:"Founder",role:"ceo"},{displayTitle:42}]){
  const res=response();await updateProfile(profileRequest(body),res);
  assert.equal(res.statusCode,400);
  assert.match(res.body.error,/Personal title/);
 }
 assert.equal(query.mock.callCount(),0);
});

test("profile reads use the Founder fallback without inferring ownership",async()=>{
 const res=response();
 await me({user:{id:userId,email:"person@example.com",created_at:null,role:"user",emailVerified:false,display_title:null}},res);
 assert.equal(res.body.user.displayTitle,"Founder");
 assert.equal(res.body.user.role,"user");
});

test("authentication loads the account title but CEO authorization remains role-based",async t=>{
 let row={id:userId,email:"person@example.com",created_at:new Date(),email_verified_at:null,display_title:"CEO",is_ceo:false};
 t.mock.method(pool,"query",async()=>({rows:[row],rowCount:1}));
 const token=async()=>new SignJWT({sub:userId}).setProtectedHeader({alg:"HS256",typ:"JWT"}).setIssuer(config.JWT_ISSUER).setAudience(config.JWT_AUDIENCE).setIssuedAt().setExpirationTime("5m").sign(config.jwtSecret);
 const request=async()=>{const authorization="Bearer "+await token();return {get:()=>authorization};};
 let req=await request(),nextCalled=false;
 await authenticate(req,response(),()=>{nextCalled=true;});
 assert.equal(nextCalled,true);
 assert.equal(req.user.displayTitle,"CEO");
 assert.equal(req.user.role,"user");
 row={...row,display_title:"Founder",is_ceo:true};
 req=await request();nextCalled=false;
 await authenticate(req,response(),()=>{nextCalled=true;});
 assert.equal(nextCalled,true);
 assert.equal(req.user.displayTitle,"Founder");
 assert.equal(req.user.role,"ceo");
});
