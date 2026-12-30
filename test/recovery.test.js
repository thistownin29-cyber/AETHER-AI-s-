import test,{after} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import argon2 from "argon2";

Object.assign(process.env,{
 NODE_ENV:"test",DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
 JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",JWT_ISSUER:"http://127.0.0.1:3000",
 JWT_AUDIENCE:"aether-ai-test",APP_ORIGIN:"http://127.0.0.1:3000",CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64),
 RECOVERY_EMAIL_API_KEY:"test-only-recovery-key",RECOVERY_EMAIL_FROM:"AETHER <recovery@example.com>"
});
const {pool}=await import("../src/db.js");
const {requestPasswordReset,confirmPasswordReset,requestEmailVerification,confirmEmailVerification}=await import("../src/recovery.js");
after(()=>pool.end());

function response(){return {statusCode:200,status(code){this.statusCode=code;return this;},json(value){this.body=value;return this;}};}
const hash=value=>createHash("sha256").update(value).digest("hex");

test("password reset stores a hash and sends a single-use URL without exposing the token to the database",async t=>{
 let inserted,delivery;
 t.mock.method(pool,"query",async(sql,params=[])=>{
  if(sql.startsWith("SELECT id,email FROM users"))return {rows:[{id:"123e4567-e89b-42d3-a456-426614174000",email:"person@example.com"}],rowCount:1};
  if(sql.startsWith("INSERT INTO auth_recovery_tokens")){inserted=params;return {rows:[],rowCount:1};}
  return {rows:[],rowCount:0};
 });
 t.mock.method(globalThis,"fetch",async(url,options)=>{delivery={url:String(url),body:JSON.parse(options.body)};return new Response("{}",{status:200});});
 const res=response();await requestPasswordReset({validated:{email:"person@example.com"}},res);
 assert.equal(res.statusCode,202);assert.ok(inserted);assert.ok(delivery);
 const text=delivery.body.text,raw=new URL(text.match(/https?:\/\/\S+/)[0]).searchParams.get("reset");
 assert.ok(text.includes("\n\n"));assert.equal(text.includes("\\n"),false);
 assert.ok(raw);assert.equal(inserted[2],hash(raw));assert.notEqual(inserted[2],raw);assert.equal(delivery.body.to[0],"person@example.com");
});

test("email verification stores a hashed expiring token and sends a verify URL",async t=>{
 let inserted,delivery;
 t.mock.method(pool,"query",async(sql,params=[])=>{
  if(sql.startsWith("INSERT INTO auth_recovery_tokens")){inserted=params;return {rows:[],rowCount:1};}
  return {rows:[],rowCount:0};
 });
 t.mock.method(globalThis,"fetch",async(url,options)=>{delivery={url:String(url),body:JSON.parse(options.body)};return new Response("{}",{status:200});});
 const res=response();await requestEmailVerification({user:{id:"123e4567-e89b-42d3-a456-426614174000",email:"person@example.com",emailVerified:false}},res);
 assert.equal(res.statusCode,202);assert.ok(inserted);assert.ok(delivery);
 const raw=new URL(delivery.body.text.match(/https?:\/\/\S+/)[0]).searchParams.get("verify");
 assert.ok(raw);assert.equal(inserted[1],"email_verification");assert.equal(inserted[2],hash(raw));assert.notEqual(inserted[2],raw);assert.ok(new Date(inserted[3])>new Date());
});

test("expired email verification links cannot verify an account",async t=>{
 let updated=false;
 t.mock.method(pool,"connect",async()=>({async query(sql){
  if(sql.startsWith("SELECT t.id"))return {rows:[{id:"token-1",user_id:"123e4567-e89b-42d3-a456-426614174000",expires_at:new Date(0),used_at:null,disabled_at:null}],rowCount:1};
  if(sql.startsWith("UPDATE users"))updated=true;
  return {rows:[],rowCount:0};
 },release(){}}));
 const res=response();await confirmEmailVerification({validated:{token:"v".repeat(43)}},res);
 assert.equal(res.statusCode,400);assert.equal(updated,false);
});

test("password reset confirmation hashes the new password and revokes sessions",async t=>{
 const raw="r".repeat(43),userId="123e4567-e89b-42d3-a456-426614174000";let passwordUpdate,sessionRevoked=false;
 t.mock.method(pool,"query",async()=>({rows:[],rowCount:0}));
 t.mock.method(pool,"connect",async()=>({async query(sql,params=[]){
  if(sql.startsWith("SELECT t.id"))return {rows:[{id:"token-1",user_id:userId,expires_at:new Date(Date.now()+60000),used_at:null,disabled_at:null}],rowCount:1};
  if(sql.startsWith("UPDATE users"))passwordUpdate=params;
  if(sql.startsWith("UPDATE refresh_sessions"))sessionRevoked=true;
  return {rows:[],rowCount:0};
 },release(){}}));
 const res=response();await confirmPasswordReset({validated:{token:raw,password:"new-secure-password"}},res);
 assert.equal(res.statusCode,200);assert.ok(passwordUpdate);assert.notEqual(passwordUpdate[0],"new-secure-password");assert.equal(await argon2.verify(passwordUpdate[0],"new-secure-password"),true);assert.equal(sessionRevoked,true);
});

test("expired recovery links cannot change a password",async t=>{
 const raw="r".repeat(43);let updated=false;
 t.mock.method(pool,"connect",async()=>({async query(sql){
  if(sql.startsWith("SELECT t.id"))return {rows:[{id:"token-1",user_id:"123e4567-e89b-42d3-a456-426614174000",expires_at:new Date(0),used_at:null,disabled_at:null}],rowCount:1};
  if(sql.startsWith("UPDATE users"))updated=true;
  return {rows:[],rowCount:0};
 },release(){}}));
 const res=response();await confirmPasswordReset({validated:{token:raw,password:"new-secure-password"}},res);
 assert.equal(res.statusCode,400);assert.equal(updated,false);assert.match(res.body.error,/invalid, expired/);
});
