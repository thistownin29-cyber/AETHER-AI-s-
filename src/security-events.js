import {pool} from "./db.js";
import {safeMetadata} from "./platform-utils.js";

export async function recordSecurityEvent(userId,eventType,metadata={}){
 if(!eventType||typeof eventType!=="string"||eventType.length>80)return;
 try{await pool.query("INSERT INTO security_events(user_id,event_type,metadata) VALUES($1,$2,$3)",[userId,eventType,JSON.stringify(safeMetadata(metadata))]);}
 catch(error){console.error("Security event recording failed:",error.message);}
}

export async function listSecurityEvents(req,res){
 const result=await pool.query("SELECT id,event_type,metadata,created_at FROM security_events WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100",[req.user.id]);
 res.json({events:result.rows});
}
