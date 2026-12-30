import {z} from "zod";
import {pool} from "./db.js";
import {config} from "./config.js";
import {briefingConsentAllows} from "./jarvis-consent.js";
import {createCipheriv,createDecipheriv,randomBytes,randomUUID} from "node:crypto";

const categories=["reminders","project_updates","important_alerts","calendar","weather","news","security","custom"];
const schema=z.object({
 assistantName:z.string().trim().min(1).max(40),
 personality:z.enum(["professional","friendly","concise","humorous","futuristic","custom"]),
 customPersonality:z.string().max(1000).default(""),
 voiceProvider:z.enum(["none","elevenlabs","openai","google","twilio"]),
 voiceId:z.string().max(100).default(""),
 language:z.string().min(2).max(20),
 locale:z.string().min(2).max(20),
 speakingRate:z.number().min(0.7).max(1.3),
 tone:z.enum(["warm","neutral","energetic","calm","formal"]),
 timezone:z.string().min(1).max(80),
 briefingEnabled:z.boolean(),
 briefingTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
 briefingDays:z.array(z.number().int().min(0).max(6)).max(7),
 quietHoursEnabled:z.boolean(),
 quietStart:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
 quietEnd:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
 maxCallsPerDay:z.number().int().min(0).max(5),
 maxCallsPerWeek:z.number().int().min(0).max(20),
 categories:z.array(z.enum(categories)).max(categories.length)
}).strict();

const defaults={
 assistantName:"AETHER",personality:"friendly",customPersonality:"",voiceProvider:"none",voiceId:"",
 language:"en",locale:"en-US",speakingRate:1,tone:"warm",timezone:"UTC",
 briefingEnabled:false,briefingTime:"08:00",briefingDays:[1,2,3,4,5],
 quietHoursEnabled:true,quietStart:"21:00",quietEnd:"08:00",
 maxCallsPerDay:1,maxCallsPerWeek:3,categories:["reminders","project_updates","important_alerts"]
};
function toApi(r){return {
 assistantName:r.assistant_name,personality:r.personality,customPersonality:r.custom_personality,
 voiceProvider:r.voice_provider,voiceId:r.voice_id,language:r.language,locale:r.locale,
 speakingRate:Number(r.speaking_rate),tone:r.tone,timezone:r.timezone,
 briefingEnabled:r.briefing_enabled,briefingTime:String(r.briefing_time).slice(0,5),
 briefingDays:r.briefing_days,quietHoursEnabled:r.quiet_hours_enabled,
 quietStart:String(r.quiet_start).slice(0,5),quietEnd:String(r.quiet_end).slice(0,5),
 maxCallsPerDay:r.max_calls_per_day,maxCallsPerWeek:r.max_calls_per_week,categories:r.categories
};}
export async function getPreferences(req,res){
 const q=await pool.query("SELECT * FROM assistant_preferences WHERE user_id=$1",[req.user.id]);
 if(!q.rows[0])return res.json({preferences:defaults});
 res.json({preferences:toApi(q.rows[0])});
}
export async function updatePreferences(req,res){
 const parsed=schema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:"One or more JARVIS settings are invalid."});
 try{new Intl.DateTimeFormat("en",{timeZone:parsed.data.timezone});Intl.getCanonicalLocales(parsed.data.locale);}catch{return res.status(400).json({error:"Choose a valid IANA timezone and language locale."});}
 const p=parsed.data;
 const q=await pool.query(`INSERT INTO assistant_preferences
 (user_id,assistant_name,personality,custom_personality,voice_provider,voice_id,language,locale,speaking_rate,tone,timezone,briefing_enabled,briefing_time,briefing_days,quiet_hours_enabled,quiet_start,quiet_end,max_calls_per_day,max_calls_per_week,categories)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
 ON CONFLICT(user_id) DO UPDATE SET assistant_name=EXCLUDED.assistant_name,personality=EXCLUDED.personality,custom_personality=EXCLUDED.custom_personality,voice_provider=EXCLUDED.voice_provider,voice_id=EXCLUDED.voice_id,language=EXCLUDED.language,locale=EXCLUDED.locale,speaking_rate=EXCLUDED.speaking_rate,tone=EXCLUDED.tone,timezone=EXCLUDED.timezone,briefing_enabled=EXCLUDED.briefing_enabled,briefing_time=EXCLUDED.briefing_time,briefing_days=EXCLUDED.briefing_days,quiet_hours_enabled=EXCLUDED.quiet_hours_enabled,quiet_start=EXCLUDED.quiet_start,quiet_end=EXCLUDED.quiet_end,max_calls_per_day=EXCLUDED.max_calls_per_day,max_calls_per_week=EXCLUDED.max_calls_per_week,categories=EXCLUDED.categories,updated_at=now() RETURNING *`,
 [req.user.id,p.assistantName,p.personality,p.customPersonality,p.voiceProvider,p.voiceId,p.language,p.locale,p.speakingRate,p.tone,p.timezone,p.briefingEnabled,p.briefingTime,p.briefingDays,p.quietHoursEnabled,p.quietStart,p.quietEnd,p.maxCallsPerDay,p.maxCallsPerWeek,p.categories]);
 res.json({preferences:toApi(q.rows[0])});
}
export async function listConsents(req,res){
 const q=await pool.query("SELECT channel,enabled,verified_at,consented_at,revoked_at,updated_at FROM notification_channel_consents WHERE user_id=$1 ORDER BY channel",[req.user.id]);
 const channels=["in_app","push","email","sms","voice"].map(channel=>q.rows.find(r=>r.channel===channel)||{channel,enabled:false,verified_at:null,consented_at:null,revoked_at:null});
 res.json({channels});
}
export async function setConsent(req,res){
 const allowed=["in_app","push","email","sms","voice"],{channel}=req.params;
 if(!allowed.includes(channel))return res.status(400).json({error:"Unsupported notification channel."});
 if(req.body?.enabled!==true)return res.status(400).json({error:"Use the disable control to revoke consent."});
 if(channel==="voice"){const q=await pool.query("SELECT c.verified_at,p.voice_provider FROM notification_channel_consents c LEFT JOIN assistant_preferences p ON p.user_id=c.user_id WHERE c.user_id=$1 AND c.channel=$2",[req.user.id,"voice"]);if(!q.rows[0]?.verified_at)return res.status(409).json({error:"Verify your phone number before enabling calls."});if(q.rows[0].voice_provider!=="twilio")return res.status(409).json({error:"Select Twilio built-in speech in JARVIS voice settings before enabling calls."});if(!twilioReady())return res.status(503).json({error:"Phone calling is not configured on this AETHER server yet."});}else if(channel!=="in_app")return res.status(409).json({error:"This channel is not ready. Verify a destination and configure its delivery provider first."});
 await pool.query(`INSERT INTO notification_channel_consents(user_id,channel,enabled,consented_at,revoked_at)
 VALUES($1,$2,true,now(),null) ON CONFLICT(user_id,channel) DO UPDATE SET enabled=true,consented_at=now(),revoked_at=null,updated_at=now()`,[req.user.id,channel]);
 res.status(201).json({channel,enabled:true});
}
export async function revokeConsent(req,res){
 const {channel}=req.params;
 if(!["in_app","push","email","sms","voice"].includes(channel))return res.status(400).json({error:"Unsupported notification channel."});
 await pool.query("UPDATE notification_channel_consents SET enabled=false,revoked_at=now(),destination_encrypted=CASE WHEN channel='voice' THEN NULL ELSE destination_encrypted END,verified_at=CASE WHEN channel='voice' THEN NULL ELSE verified_at END,updated_at=now() WHERE user_id=$1 AND channel=$2",[req.user.id,channel]);
 await pool.query("UPDATE notification_jobs SET status='cancelled' WHERE user_id=$1 AND channel=$2 AND status IN ('pending','processing')",[req.user.id,channel]);
 res.status(204).end();
}

function twilioReady(){return Boolean(config.TWILIO_ACCOUNT_SID&&config.TWILIO_API_KEY_SID&&config.TWILIO_API_KEY_SECRET&&config.TWILIO_VERIFY_SERVICE_SID&&config.TWILIO_CALLER_ID);}
function encryptionKey(){if(!config.CREDENTIAL_ENCRYPTION_KEY)throw Object.assign(new Error("Phone-number encryption is not configured."),{status:503});return Buffer.from(config.CREDENTIAL_ENCRYPTION_KEY,"hex");}
function encryptDestination(value){const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",encryptionKey(),iv);const data=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);return [iv.toString("base64"),cipher.getAuthTag().toString("base64"),data.toString("base64")].join(".");}
function decryptDestination(value){const [iv,tag,data]=value.split(".");const decipher=createDecipheriv("aes-256-gcm",encryptionKey(),Buffer.from(iv,"base64"));decipher.setAuthTag(Buffer.from(tag,"base64"));return Buffer.concat([decipher.update(Buffer.from(data,"base64")),decipher.final()]).toString("utf8");}
export async function twilioPost(path,params){
 const auth=Buffer.from(config.TWILIO_API_KEY_SID+":"+config.TWILIO_API_KEY_SECRET).toString("base64");
 const response=await fetch("https://api.twilio.com/2010-04-01/Accounts/"+config.TWILIO_ACCOUNT_SID+"/"+path,{method:"POST",headers:{Authorization:"Basic "+auth,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(params),signal:AbortSignal.timeout(20000),redirect:"error"});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Object.assign(new Error(data.message||"Telephony provider request failed."),{status:502});
 return data;
}
export async function twilioVerifyPost(path,params){
 const auth=Buffer.from(config.TWILIO_API_KEY_SID+":"+config.TWILIO_API_KEY_SECRET).toString("base64");
 const response=await fetch("https://verify.twilio.com/v2/"+path,{method:"POST",headers:{Authorization:"Basic "+auth,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(params),signal:AbortSignal.timeout(20000),redirect:"error"});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Object.assign(new Error(data.message||"Phone verification provider request failed."),{status:502});
 return data;
}
export async function startPhoneVerification(req,res){
 if(!twilioReady())return res.status(503).json({error:"Phone verification is not configured. The site owner must add Twilio server credentials first."});
 const phone=req.body?.phone;
 if(typeof phone!=="string"||!/^\+[1-9]\d{7,14}$/.test(phone))return res.status(400).json({error:"Enter a phone number in international E.164 format, for example +14155552671."});
 const encrypted=encryptDestination(phone);
 await pool.query(`INSERT INTO notification_channel_consents(user_id,channel,enabled,destination_encrypted,verified_at,consented_at,revoked_at)
 VALUES($1,'voice',false,$2,null,null,null) ON CONFLICT(user_id,channel) DO UPDATE SET enabled=false,destination_encrypted=EXCLUDED.destination_encrypted,verified_at=null,consented_at=null,revoked_at=now(),updated_at=now()`,[req.user.id,encrypted]);
 await twilioVerifyPost("Services/"+config.TWILIO_VERIFY_SERVICE_SID+"/Verifications", {To:phone,Channel:"sms"});
 res.status(202).json({message:"Verification code sent. Calls remain disabled until you confirm the code and enable voice consent."});
}
export async function confirmPhoneVerification(req,res){
 if(!twilioReady())return res.status(503).json({error:"Phone verification is not configured."});
 const code=req.body?.code;
 if(typeof code!=="string"||!/^\d{4,10}$/.test(code))return res.status(400).json({error:"Enter the verification code you received."});
 const q=await pool.query("SELECT destination_encrypted FROM notification_channel_consents WHERE user_id=$1 AND channel='voice'",[req.user.id]);
 if(!q.rows[0]?.destination_encrypted)return res.status(409).json({error:"Request a verification code first."});
 const phone=decryptDestination(q.rows[0].destination_encrypted);
 const result=await twilioVerifyPost("Services/"+config.TWILIO_VERIFY_SERVICE_SID+"/VerificationCheck",{To:phone,Code:code});
 if(result.status!=="approved")return res.status(400).json({error:"That code was not approved. Check it and try again."});
 await pool.query("UPDATE notification_channel_consents SET verified_at=now(),enabled=false,updated_at=now() WHERE user_id=$1 AND channel='voice'",[req.user.id]);
 res.json({verified:true,message:"Phone verified. Enable Phone calls separately to give explicit call consent."});
}
function localClock(timeZone){
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
 return Number(parts.find(p=>p.type==="hour").value)*60+Number(parts.find(p=>p.type==="minute").value);
}
function inQuietHours(now,start,end){
 if(start===end)return true;
 return start<end?now>=start&&now<end:now>=start||now<end;
}
export async function previewCall(req,res){
 if(!twilioReady())return res.status(503).json({error:"Phone calling is not configured on this AETHER server."});
 const q=await pool.query(`SELECT c.destination_encrypted,c.verified_at,c.enabled,COALESCE(p.timezone,'UTC') AS timezone,COALESCE(p.quiet_hours_enabled,true) AS quiet_hours_enabled,COALESCE(p.quiet_start,'21:00'::time) AS quiet_start,COALESCE(p.quiet_end,'08:00'::time) AS quiet_end,COALESCE(p.max_calls_per_day,1) AS max_calls_per_day,COALESCE(p.max_calls_per_week,3) AS max_calls_per_week,COALESCE(p.locale,'en-US') AS locale,COALESCE(p.voice_provider,'none') AS voice_provider,COALESCE(p.assistant_name,'AETHER') AS assistant_name
 FROM notification_channel_consents c LEFT JOIN assistant_preferences p ON p.user_id=c.user_id
 WHERE c.user_id=$1 AND c.channel='voice'`,[req.user.id]);
 const row=q.rows[0];
 if(!row?.enabled||!row.verified_at||!row.destination_encrypted||row.voice_provider!=="twilio")return res.status(403).json({error:"Verify your number and explicitly enable phone-call consent first."});
 const timezone=row.timezone||"UTC",clock=localClock(timezone);
 const toMinutes=v=>{const [h,m]=String(v||"00:00").slice(0,5).split(":").map(Number);return h*60+m;};
 if(row.quiet_hours_enabled&&inQuietHours(clock,toMinutes(row.quiet_start||"21:00"),toMinutes(row.quiet_end||"08:00")))return res.status(403).json({error:"Quiet hours are active in your timezone. Change your schedule before requesting a test call."});
 const counts=await pool.query("SELECT count(*) FILTER (WHERE created_at>now()-interval '24 hours')::int AS day,count(*) FILTER (WHERE created_at>now()-interval '7 days')::int AS week FROM notification_jobs WHERE user_id=$1 AND channel='voice' AND status IN ('pending','sent')",[req.user.id]);
 if(counts.rows[0].day>=(row.max_calls_per_day??1)||counts.rows[0].week>=(row.max_calls_per_week??3))return res.status(429).json({error:"Your configured call-frequency limit has been reached."});
 const globalCalls=await pool.query("SELECT count(*)::int AS total FROM notification_jobs WHERE channel='voice' AND created_at>now()-interval '24 hours' AND status IN ('pending','processing','sent')");
 if(globalCalls.rows[0].total>=config.JARVIS_GLOBAL_CALLS_PER_DAY)return res.status(429).json({error:"AETHER has reached its daily outbound-call safety limit. Try again tomorrow."});
 const id=randomUUID(),message="Hello. This is "+(row.assistant_name||"AETHER")+", your AI assistant. This is the test call you requested. You can turn off phone calls at any time in your AETHER settings. Goodbye.";
 await pool.query("INSERT INTO notification_jobs(id,user_id,channel,category,title,body,scheduled_at,status,idempotency_key) VALUES($1,$2,'voice','test','AETHER test call',$3,now(),'pending',$4)",[id,req.user.id,message,id]);
 try{
  const xml='<Response><Say language="'+String(row.locale||"en-US").replace(/[^a-zA-Z0-9-]/g,"")+'">'+xmlEscape(message)+'</Say><Hangup/></Response>';
  const call=await twilioPost("Calls.json",{To:decryptDestination(row.destination_encrypted),From:config.TWILIO_CALLER_ID,Twiml:xml});
  await pool.query("UPDATE notification_jobs SET status='sent',sent_at=now() WHERE id=$1",[id]);
  await pool.query("INSERT INTO notification_delivery_events(job_id,provider,provider_message_id,status) VALUES($1,'twilio',$2,'queued')",[id,call.sid||null]);
  res.status(202).json({queued:true,message:"Your test call has been requested. Your carrier/provider may take a moment to connect it."});
 }catch(e){await pool.query("UPDATE notification_jobs SET status='failed' WHERE id=$1",[id]);throw e;}
}

export async function listDeliveries(req,res){
 const q=await pool.query("SELECT id,channel,category,title,body,status,scheduled_at,sent_at,created_at FROM notification_jobs WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30",[req.user.id]);
 res.json({deliveries:q.rows});
}

let briefingWorkerRunning=false,lastJarvisCleanup=0;
function xmlEscape(value){return String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");}
async function queueDueBriefings(){
 await pool.query("INSERT INTO notification_jobs(user_id,channel,category,title,body,scheduled_at,status,idempotency_key) "+
 "SELECT p.user_id,c.channel,'daily_briefing','Your AETHER daily briefing','Preparing your personal briefing…',now(),'pending',"+
 "'briefing:'||p.user_id::text||':'||to_char(now() AT TIME ZONE p.timezone,'YYYY-MM-DD')||':'||c.channel "+
 "FROM assistant_preferences p JOIN notification_channel_consents c ON c.user_id=p.user_id AND c.enabled=true "+
 "AND (c.channel='in_app' OR (c.channel='voice' AND c.verified_at IS NOT NULL AND $1::boolean)) "+
 "WHERE p.briefing_enabled=true AND to_char(now() AT TIME ZONE p.timezone,'HH24:MI')=to_char(p.briefing_time,'HH24:MI') "+
 "AND EXTRACT(DOW FROM now() AT TIME ZONE p.timezone)::int=ANY(p.briefing_days) ON CONFLICT(idempotency_key) DO NOTHING",[twilioReady()]);
}
async function claimBriefings(){
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  await client.query("UPDATE notification_jobs SET status='failed' WHERE status='processing' AND channel='voice' AND claimed_at<now()-interval '10 minutes'");
  await client.query("UPDATE notification_jobs SET status='pending',claimed_at=null WHERE status='processing' AND channel='in_app' AND claimed_at<now()-interval '10 minutes'");
  const q=await client.query("SELECT id,user_id,channel FROM notification_jobs WHERE channel IN ('voice','in_app') AND category='daily_briefing' AND status='pending' AND scheduled_at<=now() ORDER BY scheduled_at LIMIT 3 FOR UPDATE SKIP LOCKED");
  if(q.rows.length)await client.query("UPDATE notification_jobs SET status='processing',claimed_at=now() WHERE id=ANY($1::uuid[])",[q.rows.map(r=>r.id)]);
  await client.query("COMMIT");return q.rows;
 }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
}
async function deliverBriefing(job){
 const initialJob=await pool.query("SELECT status FROM notification_jobs WHERE id=$1 AND user_id=$2",[job.id,job.user_id]);
 const q=await pool.query("SELECT c.destination_encrypted,c.verified_at,c.enabled,c.revoked_at,p.briefing_enabled,p.timezone,p.quiet_hours_enabled,p.quiet_start,p.quiet_end,p.max_calls_per_day,p.max_calls_per_week,p.locale,p.language,p.voice_provider,p.categories,p.assistant_name,p.personality,p.custom_personality,p.tone "+
 "FROM notification_channel_consents c JOIN assistant_preferences p ON p.user_id=c.user_id WHERE c.user_id=$1 AND c.channel=$2",[job.user_id,job.channel]);
 const settings=q.rows[0];
 if(!briefingConsentAllows({channel:job.channel,consent:settings,jobStatus:initialJob.rows[0]?.status})){await pool.query("UPDATE notification_jobs SET status='cancelled' WHERE id=$1 AND status='processing'",[job.id]);return;}
 const clock=localClock(settings.timezone),toMinutes=v=>{const [h,m]=String(v).slice(0,5).split(":").map(Number);return h*60+m;};
 if(settings.quiet_hours_enabled&&inQuietHours(clock,toMinutes(settings.quiet_start),toMinutes(settings.quiet_end))){await pool.query("UPDATE notification_jobs SET status='cancelled' WHERE id=$1",[job.id]);return;}
 if(job.channel==="voice"){
  const counts=await pool.query("SELECT count(*) FILTER (WHERE created_at>now()-interval '24 hours')::int AS day,count(*) FILTER (WHERE created_at>now()-interval '7 days')::int AS week FROM notification_jobs WHERE user_id=$1 AND channel='voice' AND status IN ('processing','sent') AND id<>$2",[job.user_id,job.id]);
  if(counts.rows[0].day>=(settings.max_calls_per_day??1)||counts.rows[0].week>=(settings.max_calls_per_week??3)){await pool.query("UPDATE notification_jobs SET status='cancelled' WHERE id=$1",[job.id]);return;}
  const globalCalls=await pool.query("SELECT count(*)::int AS total FROM notification_jobs WHERE channel='voice' AND created_at>now()-interval '24 hours' AND status IN ('pending','processing','sent') AND id<>$1",[job.id]);
  if(globalCalls.rows[0].total>=config.JARVIS_GLOBAL_CALLS_PER_DAY){await pool.query("UPDATE notification_jobs SET status='cancelled' WHERE id=$1",[job.id]);return;}
 }
 try{
  const reused=await pool.query("SELECT body FROM notification_jobs WHERE user_id=$1 AND category='daily_briefing' AND channel<>$2 AND status='sent' AND created_at>now()-interval '2 hours' ORDER BY created_at DESC LIMIT 1",[job.user_id,job.channel]);
  let spoken=reused.rows[0]?.body;
  if(!spoken){
   const history=await pool.query("SELECT m.role,m.content FROM chat_messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.user_id=$1 ORDER BY m.created_at DESC LIMIT 16",[job.user_id]);
   const messages=[{role:"system",content:"You are "+(settings.assistant_name||"AETHER")+", preparing a brief daily update. Follow this personality preset: "+(settings.personality||"friendly")+". Preferred tone: "+(settings.tone||"warm")+". Additional user instructions: "+(settings.custom_personality||"none")+". Respond in language "+(settings.language||"en")+" with locale "+(settings.locale||"en-US")+". Focus on these categories: "+(settings.categories||[]).join(", ")+". Summarize only themes and unfinished tasks from recent conversation history. Never invent calendar events, news, weather, or external facts. If there is no useful recent activity, say there are no new workspace updates. Keep it discreet and under 120 words. Do not mention private secrets or repeat API keys."},...history.rows.reverse()];
   const generated=await (await import("./providers.js")).generateReply(job.user_id,"auto",undefined,messages);
   spoken=String(generated.text).replace(/\s+/g," ").slice(0,1200);
  }
  const consentCheck=await pool.query("SELECT c.enabled,c.revoked_at,c.verified_at,c.destination_encrypted,p.briefing_enabled,p.voice_provider FROM notification_channel_consents c LEFT JOIN assistant_preferences p ON p.user_id=c.user_id WHERE c.user_id=$1 AND c.channel=$2",[job.user_id,job.channel]);
  const jobCheck=await pool.query("SELECT status FROM notification_jobs WHERE id=$1",[job.id]);
  if(!briefingConsentAllows({channel:job.channel,consent:consentCheck.rows[0],jobStatus:jobCheck.rows[0]?.status})){await pool.query("UPDATE notification_jobs SET status='cancelled' WHERE id=$1 AND status='processing'",[job.id]);return;}
  if(job.channel==="in_app"){
   await pool.query("UPDATE notification_jobs SET body=$2,status='sent',sent_at=now() WHERE id=$1",[job.id,spoken]);
   await pool.query("INSERT INTO notification_delivery_events(job_id,provider,status) VALUES($1,'internal','delivered')",[job.id]);return;
  }
  const body="Hello. This is "+(settings.assistant_name||"AETHER")+" with your scheduled briefing. "+spoken;
  const xml='<Response><Say language="'+String(settings.locale||"en-US").replace(/[^a-zA-Z0-9-]/g,"")+'">'+xmlEscape(body)+'</Say><Hangup/></Response>';
  const call=await twilioPost("Calls.json",{To:decryptDestination(consentCheck.rows[0].destination_encrypted),From:config.TWILIO_CALLER_ID,Twiml:xml});
  await pool.query("UPDATE notification_jobs SET body=$2,status='sent',sent_at=now() WHERE id=$1",[job.id,body]);
  await pool.query("INSERT INTO notification_delivery_events(job_id,provider,provider_message_id,status) VALUES($1,'twilio',$2,'queued')",[job.id,call.sid||null]);
 }catch(e){await pool.query("UPDATE notification_jobs SET status='failed' WHERE id=$1",[job.id]);console.error("AETHER JARVIS briefing delivery failed:",e.message);}
}
export async function runScheduledBriefings(){
 if(briefingWorkerRunning||!config.JARVIS_SCHEDULER_ENABLED)return;
 briefingWorkerRunning=true;
 try{if(Date.now()-lastJarvisCleanup>86400000){await pool.query("DELETE FROM notification_jobs WHERE created_at<now()-interval '30 days'");lastJarvisCleanup=Date.now();}await queueDueBriefings();const jobs=await claimBriefings();for(const job of jobs)await deliverBriefing(job);}
 catch(e){console.error("AETHER JARVIS scheduler error:",e.message);}
 finally{briefingWorkerRunning=false;}
}
