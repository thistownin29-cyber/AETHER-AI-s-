import {createHash,randomBytes} from "node:crypto";
import argon2 from "argon2";
import {config} from "./config.js";
import {pool} from "./db.js";
import {recordSecurityEvent} from "./security-events.js";

const hash=value=>createHash("sha256").update(value).digest("hex");
export const recoveryEmailConfigured=()=>Boolean(config.RECOVERY_EMAIL_API_KEY&&config.RECOVERY_EMAIL_FROM);
const genericResetMessage="If an account matches that email, a password reset link has been sent. The link expires shortly and can be used once.";

async function deliverRecoveryEmail({to,subject,text}){
 if(!recoveryEmailConfigured())return false;
 let response;
 try{
  response=await fetch("https://api.resend.com/emails",{
   method:"POST",
   headers:{Authorization:"Bearer "+config.RECOVERY_EMAIL_API_KEY,"Content-Type":"application/json"},
   body:JSON.stringify({from:config.RECOVERY_EMAIL_FROM,to:[to],subject,text}),
   signal:AbortSignal.timeout(15000),redirect:"error"
  });
 }catch{throw Object.assign(new Error("The recovery email provider could not be reached."),{status:502});}
 if(!response.ok)throw Object.assign(new Error("The recovery email provider rejected the message."),{status:502});
 return true;
}

function recoveryUrl(kind,token){
 const url=new URL("/",config.APP_ORIGIN);
 url.searchParams.set(kind,token);
 return url.toString();
}

async function sendRecoveryToken(user,purpose){
 if(!recoveryEmailConfigured())return false;
 const token=randomBytes(32).toString("base64url"),tokenHash=hash(token);
 const expiresAt=new Date(Date.now()+config.RECOVERY_TOKEN_TTL_MINUTES*60000);
 await pool.query("UPDATE auth_recovery_tokens SET used_at=now() WHERE user_id=$1 AND purpose=$2 AND used_at IS NULL",[user.id,purpose]);
 await pool.query("INSERT INTO auth_recovery_tokens(user_id,purpose,token_hash,expires_at) VALUES($1,$2,$3,$4)",[user.id,purpose,tokenHash,expiresAt]);
 const verification=purpose==="email_verification";
 const url=recoveryUrl(verification?"verify":"reset",token);
 try{
  return await deliverRecoveryEmail({
   to:user.email,
   subject:verification?"Verify your AETHER email":"Reset your AETHER password",
   text:verification?`Verify your AETHER email address by opening this single-use link: ${url}\n\nThis link expires in ${config.RECOVERY_TOKEN_TTL_MINUTES} minutes. If you did not create an AETHER account, you can ignore this message.`:`Reset your AETHER password by opening this single-use link: ${url}\n\nThis link expires in ${config.RECOVERY_TOKEN_TTL_MINUTES} minutes. If you did not request a reset, you can ignore this message and your password will remain unchanged.`
  });
 }catch(error){
  await pool.query("DELETE FROM auth_recovery_tokens WHERE token_hash=$1",[tokenHash]).catch(()=>{});
  throw error;
 }
}

export async function sendEmailVerification(user){
 try{return await sendRecoveryToken(user,"email_verification");}
 catch(error){console.error("Recovery email delivery failed:",error.message);return false;}
}

export function recoveryStatus(_req,res){
 res.json({passwordReset:true,emailVerification:true,emailDeliveryConfigured:recoveryEmailConfigured()});
}

export async function requestPasswordReset(req,res){
 if(!recoveryEmailConfigured())return res.status(503).json({error:"Password recovery email is not configured on this server. Contact the deployment owner.",code:"RECOVERY_EMAIL_NOT_CONFIGURED"});
 const email=req.validated.email.trim().toLowerCase();
 const found=await pool.query("SELECT id,email FROM users WHERE email_normalized=lower(trim($1)) AND disabled_at IS NULL",[email]);
 if(found.rowCount){
  try{await sendRecoveryToken(found.rows[0],"password_reset");}
  catch(error){console.error("Password recovery email delivery failed:",error.message);}
 }
 // The same response for known and unknown addresses avoids account enumeration.
 res.status(202).json({message:genericResetMessage});
}

export async function confirmPasswordReset(req,res){
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  const found=await client.query(`SELECT t.id,t.user_id,t.expires_at,t.used_at,u.disabled_at
   FROM auth_recovery_tokens t JOIN users u ON u.id=t.user_id
   WHERE t.token_hash=$1 AND t.purpose='password_reset' FOR UPDATE`,[hash(req.validated.token)]);
  const token=found.rows[0];
  if(!token||token.used_at||new Date(token.expires_at)<=new Date()||token.disabled_at){
   await client.query("ROLLBACK");
   return res.status(400).json({error:"This password reset link is invalid, expired, or already used."});
  }
  const passwordHash=await argon2.hash(req.validated.password,{type:argon2.argon2id});
  await client.query("UPDATE users SET password_hash=$1,password_changed_at=now(),updated_at=now() WHERE id=$2",[passwordHash,token.user_id]);
  await client.query("UPDATE refresh_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL",[token.user_id]);
  await client.query("UPDATE auth_recovery_tokens SET used_at=now() WHERE user_id=$1 AND purpose='password_reset'",[token.user_id]);
  await client.query("COMMIT");
  await recordSecurityEvent(token.user_id,"password_reset_completed");
  res.json({success:true,message:"Password updated. Sign in with your new password."});
 }catch(error){await client.query("ROLLBACK").catch(()=>{});throw error;}
 finally{client.release();}
}

export async function requestEmailVerification(req,res){
 if(req.user.emailVerified)return res.json({message:"Your email address is already verified."});
 if(!recoveryEmailConfigured())return res.status(503).json({error:"Email verification is not configured on this server. Contact the deployment owner.",code:"RECOVERY_EMAIL_NOT_CONFIGURED"});
 const sent=await sendEmailVerification({id:req.user.id,email:req.user.email});
 if(!sent)return res.status(503).json({error:"The verification email could not be sent. Try again later.",code:"RECOVERY_EMAIL_DELIVERY_FAILED"});
 res.status(202).json({message:"Verification email sent. Open the single-use link in that message."});
}

export async function confirmEmailVerification(req,res){
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  const found=await client.query(`SELECT t.id,t.user_id,t.expires_at,t.used_at,u.disabled_at
   FROM auth_recovery_tokens t JOIN users u ON u.id=t.user_id
   WHERE t.token_hash=$1 AND t.purpose='email_verification' FOR UPDATE`,[hash(req.validated.token)]);
  const token=found.rows[0];
  if(!token||token.used_at||new Date(token.expires_at)<=new Date()||token.disabled_at){
   await client.query("ROLLBACK");
   return res.status(400).json({error:"This email verification link is invalid, expired, or already used."});
  }
  await client.query("UPDATE users SET email_verified_at=COALESCE(email_verified_at,now()),updated_at=now() WHERE id=$1",[token.user_id]);
  await client.query("UPDATE auth_recovery_tokens SET used_at=now() WHERE user_id=$1 AND purpose='email_verification'",[token.user_id]);
  await client.query("COMMIT");
  await recordSecurityEvent(token.user_id,"email_verification_completed");
  res.json({success:true,message:"Email address verified. You can now sign in."});
 }catch(error){await client.query("ROLLBACK").catch(()=>{});throw error;}
 finally{client.release();}
}
