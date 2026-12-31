import {randomBytes,createHash,timingSafeEqual} from "node:crypto";
import argon2 from "argon2";
import {SignJWT,jwtVerify} from "jose";
import {z} from "zod";
import {config} from "./config.js";
import {pool} from "./db.js";
import {sendEmailVerification} from "./recovery.js";
import {DEFAULT_DISPLAY_TITLE,normalizeDisplayTitle,resolveDisplayTitle} from "./profile-utils.js";

const COOKIE="aether_refresh";
const profileSchema=z.object({displayTitle:z.string()}).strict();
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
 const client=await pool.connect();let user;
 try{
  await client.query("BEGIN");
  const passwordHash=await argon2.hash(req.validated.password,{type:argon2.argon2id});
  const q=await client.query("INSERT INTO users(email,password_hash,display_title) VALUES($1,$2,$3) RETURNING id,email,display_title,created_at",[req.validated.email.trim(),passwordHash,DEFAULT_DISPLAY_TITLE]);
  user=q.rows[0];
  const refresh=await newSession(client,user.id,req);
  await client.query("COMMIT");setCookie(res,refresh);
 }catch(e){
  await client.query("ROLLBACK").catch(()=>{});
  if(e.code==="23505")return res.status(409).json({error:"An account with that email already exists."});
  throw e;
 }finally{client.release();}
 const emailVerificationSent=await sendEmailVerification(user);
 res.status(201).json({user:{id:user.id,email:user.email,createdAt:user.created_at,displayTitle:resolveDisplayTitle(user.display_title),emailVerified:false},accessToken:await accessToken(user.id),tokenType:"Bearer",expiresIn:config.ACCESS_TOKEN_TTL_SECONDS,emailVerificationSent});
}

export async function login(req,res){
 const q=await pool.query("SELECT id,email,password_hash,disabled_at,email_verified_at,display_title FROM users WHERE email_normalized=lower(trim($1))",[req.validated.email]);
 const u=q.rows[0],ok=u&&!u.disabled_at&&await argon2.verify(u.password_hash,req.validated.password).catch(()=>false);
 if(!ok)return res.status(401).json({error:"Invalid email or password."});
 const c=await pool.connect();let refresh;
 try{
  await c.query("BEGIN");refresh=await newSession(c,u.id,req);await c.query("COMMIT");
 }catch(e){await c.query("ROLLBACK").catch(()=>{});throw e;}
 finally{c.release();}
 setCookie(res,refresh);
 res.json({user:{id:u.id,email:u.email,displayTitle:resolveDisplayTitle(u.display_title),emailVerified:Boolean(u.email_verified_at)},accessToken:await accessToken(u.id),tokenType:"Bearer",expiresIn:config.ACCESS_TOKEN_TTL_SECONDS});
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
 }catch(e){await c.query("ROLLBACK").catch(()=>{});throw e;}finally{c.release();}
}

export async function logout(req,res){
 const token=req.cookies?.[COOKIE];if(token)await pool.query("UPDATE refresh_sessions SET revoked_at=COALESCE(revoked_at,now()) WHERE token_hash=$1",[hash(token)]);
 clearCookie(res);res.status(204).end();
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
  const q=await pool.query("SELECT u.id,u.email,u.created_at,u.email_verified_at,u.display_title,(c.user_id IS NOT NULL) AS is_ceo FROM users u LEFT JOIN ceo_ownership c ON c.user_id=u.id AND c.singleton=true WHERE u.id=$1 AND u.disabled_at IS NULL",[payload.sub]);
  if(!q.rows[0])return res.status(401).json({error:"Account is unavailable."});
  req.user={...q.rows[0],displayTitle:resolveDisplayTitle(q.rows[0].display_title),emailVerified:Boolean(q.rows[0].email_verified_at),role:q.rows[0].is_ceo?"ceo":"user"};next();
 }catch{return res.status(401).json({error:"Invalid or expired access token."});}
}

export async function me(req,res){res.json({user:{id:req.user.id,email:req.user.email,createdAt:req.user.created_at,role:req.user.role,displayTitle:resolveDisplayTitle(req.user.displayTitle??req.user.display_title),emailVerified:Boolean(req.user.emailVerified)}});}

export async function updateProfile(req,res){
 const parsed=profileSchema.safeParse(req.body);
 const displayTitle=parsed.success?normalizeDisplayTitle(parsed.data.displayTitle):null;
 if(!displayTitle)return res.status(400).json({error:"Personal title must contain 1–80 characters without control characters."});
 const q=await pool.query("UPDATE users SET display_title=$1,updated_at=now() WHERE id=$2 RETURNING id,email,created_at,display_title,email_verified_at",[displayTitle,req.user.id]);
 if(!q.rowCount)return res.status(404).json({error:"Account not found."});
 const u=q.rows[0];
 res.json({user:{id:u.id,email:u.email,createdAt:u.created_at,role:req.user.role,displayTitle:resolveDisplayTitle(u.display_title),emailVerified:Boolean(u.email_verified_at)}});
}
