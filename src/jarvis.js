import {z} from "zod";
import {pool} from "./db.js";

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
 try{new Intl.DateTimeFormat("en",{timeZone:parsed.data.timezone});}catch{return res.status(400).json({error:"Choose a valid IANA timezone."});}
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
 if(channel!=="in_app")return res.status(409).json({error:"This channel cannot be enabled until its destination is verified and its delivery provider is configured. No messages or calls have been sent."});
 await pool.query(`INSERT INTO notification_channel_consents(user_id,channel,enabled,consented_at,revoked_at)
 VALUES($1,$2,true,now(),null) ON CONFLICT(user_id,channel) DO UPDATE SET enabled=true,consented_at=now(),revoked_at=null,updated_at=now()`,[req.user.id,channel]);
 res.status(201).json({channel,enabled:true});
}
export async function revokeConsent(req,res){
 const {channel}=req.params;
 if(!["in_app","push","email","sms","voice"].includes(channel))return res.status(400).json({error:"Unsupported notification channel."});
 await pool.query("UPDATE notification_channel_consents SET enabled=false,revoked_at=now(),updated_at=now() WHERE user_id=$1 AND channel=$2",[req.user.id,channel]);
 await pool.query("UPDATE notification_jobs SET status='cancelled' WHERE user_id=$1 AND channel=$2 AND status='pending'",[req.user.id,channel]);
 res.status(204).end();
}
