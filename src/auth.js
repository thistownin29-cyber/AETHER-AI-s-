import {randomBytes,createHash} from "node:crypto";
import argon2 from "argon2";
import {SignJWT,jwtVerify} from "jose";
import {config} from "./config.js";
import {pool} from "./db.js";
const COOKIE="aether_refresh";
const hash=v=>createHash("sha256").update(v).digest("hex");
const expires=()=>new Date(Date.now()+config.REFRESH_TOKEN_TTL_DAYS*86400000);
export const cookieOptions={httpOnly:true,secure:config.secureCookies,sameSite:"strict",path:"/api/auth",maxAge:config.REFRESH_TOKEN_TTL_DAYS*86400000};
const clearCookie=res=>res.clearCookie(COOKIE,{...cookieOptions,maxAge:undefined});
const setCookie=(res,v)=>res.cookie(COOKIE,v,cookieOptions);
async function accessToken(id){return new SignJWT({sub:id}).setProtectedHeader({alg:"HS256",typ:"JWT"}).setIssuer(config.JWT_ISSUER).setAudience(config.JWT_AUDIENCE).setIssuedAt().setExpirationTime(`${config.ACCESS_TOKEN_TTL_SECONDS}s`).sign(config.jwtSecret);}
async function newSession(client,id,req){
 const token=randomBytes(48).toString("base64url");
 await client.query("INSERT INTO refresh_sessions(user_id,token_hash,expires_at,user_agent,ip_address) VALUES($1,$2,$3,$4,$5)",[id,hash(token),expires(),req.get("user-agent")?.slice(0,500)??null,req.ip]);
 return token;
}
export async function register(req,res){
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  const passwordHash=await argon2.hash(req.validated.password,{type:argon2.argon2id});
  const q=await client.query("INSERT INTO users(email,password_hash) VALUES($1,$2) RETURNING id,email,created_at",[req.validated.email.trim(),passwordHash]);
  const user=q.rows[0],refresh=await newSession(client,user.id,req);
  await client.query("COMMIT");setCookie(res,refresh);
  res.status(201).json({user:{id:user.id,email:user.email,createdAt:user.created_at},accessToken:await accessToken(user.id),tokenType:"Bearer",expiresIn:config.ACCESS_TOKEN_TTL_SECONDS});
 }catch(e){await client.query("ROLLBACK");if(e.code==="23505")return res.status(409).json({error:"An account with that email already exists."});throw e;}finally{client.release();}
}
export async function login(req,res){
 const q=await pool.query("SELECT id,email,password_hash,disabled_at FROM users WHERE email_normalized=lower(trim($1))",[req.validated.email]);
 const u=q.rows[0],ok=u&&!u.disabled_at&&await argon2.verify(u.password_hash,req.validated.password).catch(()=>false);
 if(!ok)return res.status(401).json({error:"Invalid email or password."});
 const c=await pool.connect();
 try{await c.query("BEGIN");const refresh=await newSession(c,u.id,req);await c.query("COMMIT");setCookie(res,refresh);res.json({user:{id:u.id,email:u.email},accessToken:await accessToken(u.id),tokenType:"Bearer",expiresIn:config.ACCESS_TOKEN_TTL_SECONDS});}
 catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
}
export async function refresh(req,res){
 const old=req.cookies?.[COOKIE];if(!old)return res.status(401).json({error:"Refresh session required."});
 const c=await pool.connect();
 try{
  await c.query("BEGIN");
  const q=await c.query("SELECT id,user_id,expires_at,revoked_at FROM refresh_sessions WHERE token_hash=$1 FOR UPDATE",[hash(old)]);
  const s=q.rows[0];
  if(!s||s.revoked_at||new Date(s.expires_at)<=new Date()){
   if(s?.revoked_at)await c.query("UPDATE refresh_sessions SET revoked_at=COALESCE(revoked_at,now()) WHERE user_id=$1",[s.user_id]);
   await c.query("COMMIT");clearCookie(res);return res.status(401).json({error:"Refresh session is invalid or expired. Sign in again."});
  }
  const next=await newSession(c,s.user_id,req);
  const n=await c.query("SELECT id FROM refresh_sessions WHERE token_hash=$1",[hash(next)]);
  await c.query("UPDATE refresh_sessions SET revoked_at=now(),replaced_by=$2 WHERE id=$1",[s.id,n.rows[0].id]);
  await c.query("COMMIT");setCookie(res,next);
  res.json({accessToken:await accessToken(s.user_id),tokenType:"Bearer",expiresIn:config.ACCESS_TOKEN_TTL_SECONDS});
 }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
}
export async function logout(req,res){
 const token=req.cookies?.[COOKIE];if(token)await pool.query("UPDATE refresh_sessions SET revoked_at=COALESCE(revoked_at,now()) WHERE token_hash=$1",[hash(token)]);
 clearCookie(res);res.status(204).end();
}
export async function requestPasswordReset(req,res){
 const {email}=req.validatedResetRequest;
 if(!config.RESEND_API_KEY||!config.MAIL_FROM)return res.status(503).json({error:"Email password recovery is not configured yet. Please contact AETHER support."});
 const userResult=await pool.query("SELECT id,email FROM users WHERE email_normalized=lower(trim($1)) AND disabled_at IS NULL",[email]);
 const user=userResult.rows[0];
 if(user){
  const token=randomBytes(32).toString("base64url"),tokenHash=hash(token),expiresAt=new Date(Date.now()+30*60*1000);
  await pool.query("UPDATE password_reset_tokens SET used_at=COALESCE(used_at,now()) WHERE user_id=$1 AND used_at IS NULL",[user.id]);
  await pool.query("INSERT INTO password_reset_tokens(user_id,token_hash,expires_at) VALUES($1,$2,$3)",[user.id,tokenHash,expiresAt]);
  const link=config.APP_ORIGIN+"/?reset="+encodeURIComponent(token);
  const mail=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+config.RESEND_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:config.MAIL_FROM,to:[user.email],subject:"Reset your AETHER AI password",text:"We received a request to reset your AETHER AI password. Open this link within 30 minutes to choose a new password: "+link+"\n\nIf you did not request this, you can ignore this email.",html:"<p>We received a request to reset your AETHER AI password.</p><p><a href=\\""+link+"\\">Reset your password</a></p><p>This link expires in 30 minutes. If you did not request this, you can ignore this email.</p>"})});
  if(!mail.ok){await pool.query("UPDATE password_reset_tokens SET used_at=now() WHERE token_hash=$1",[tokenHash]);throw Object.assign(new Error("The reset email could not be sent. Please try again later."),{status:502});}
 }
 res.json({success:true,message:"If an account exists for that email, a password reset link has been sent."});
}
export async function completePasswordReset(req,res){
 const {token,password}=req.validatedResetComplete,tokenHash=hash(token),client=await pool.connect();
 try{
  await client.query("BEGIN");
  const result=await client.query("SELECT id,user_id FROM password_reset_tokens WHERE token_hash=$1 AND used_at IS NULL AND expires_at>now() FOR UPDATE",[tokenHash]);
  const reset=result.rows[0];
  if(!reset){await client.query("ROLLBACK");return res.status(400).json({error:"This password reset link is invalid, expired, or already used. Request a new one."});}
  const passwordHash=await argon2.hash(password,{type:argon2.argon2id});
  await client.query("UPDATE users SET password_hash=$1,updated_at=now() WHERE id=$2 AND disabled_at IS NULL",[passwordHash,reset.user_id]);
  await client.query("UPDATE refresh_sessions SET revoked_at=COALESCE(revoked_at,now()) WHERE user_id=$1",[reset.user_id]);
  await client.query("UPDATE password_reset_tokens SET used_at=now() WHERE id=$1",[reset.id]);
  await client.query("UPDATE password_reset_tokens SET used_at=COALESCE(used_at,now()) WHERE user_id=$1 AND id<>$2",[reset.user_id,reset.id]);
  await client.query("COMMIT");clearCookie(res);
  res.json({success:true,message:"Password updated. Sign in with your new password."});
 }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
}
export async function claimCeo(req,res){
 const supplied=req.body?.setupToken;
 if(!config.CEO_EMAIL||!config.CEO_SETUP_TOKEN||typeof supplied!=="string")return res.status(503).json({error:"CEO setup is not configured on the server."});
 if(req.user.email.trim().toLowerCase()!==config.CEO_EMAIL)return res.status(403).json({error:"This account is not the configured CEO email."});
 const expected=createHash("sha256").update(config.CEO_SETUP_TOKEN).digest();
 const actual=createHash("sha256").update(supplied).digest();
 if(!timingSafeEqual(expected,actual))return res.status(403).json({error:"Invalid CEO setup token."});
 const result=await pool.query("INSERT INTO ceo_ownership(singleton,user_id) VALUES(true,$1) ON CONFLICT(singleton) DO NOTHING RETURNING user_id",[req.user.id]);
 if(!result.rowCount){
  const owner=await pool.query("SELECT user_id FROM ceo_ownership WHERE singleton=true");
  if(owner.rows[0]?.user_id!==req.user.id)return res.status(409).json({error:"A CEO account has already been claimed."});
 }
 res.json({success:true,role:"ceo"});
}
export async function authenticate(req,res,next){
 const h=req.get("authorization");if(!h?.startsWith("Bearer "))return res.status(401).json({error:"Authentication required."});
 try{
  const {payload}=await jwtVerify(h.slice(7),config.jwtSecret,{issuer:config.JWT_ISSUER,audience:config.JWT_AUDIENCE,algorithms:["HS256"]});
  if(!payload.sub)throw new Error("Missing subject");
  const q=await pool.query("SELECT u.id,u.email,u.created_at,(c.user_id IS NOT NULL) AS is_ceo FROM users u LEFT JOIN ceo_ownership c ON c.user_id=u.id AND c.singleton=true WHERE u.id=$1 AND u.disabled_at IS NULL",[payload.sub]);
  if(!q.rows[0])return res.status(401).json({error:"Account is unavailable."});
  req.user={...q.rows[0],role:q.rows[0].is_ceo?"ceo":"user"};next();
 }catch{return res.status(401).json({error:"Invalid or expired access token."});}
}
export async function me(req,res){res.json({user:{id:req.user.id,email:req.user.email,createdAt:req.user.created_at,role:req.user.role}});}
