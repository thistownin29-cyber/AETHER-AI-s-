import {pool} from "./db.js";

/** Read only the preferences needed for chat style; keep delivery data private. */
export async function getAssistantStylePreferences(userId){
 const q=await pool.query("SELECT assistant_name,personality,custom_personality,language,locale,tone FROM assistant_preferences WHERE user_id=$1",[userId]);
 const row=q.rows[0];
 if(!row)return null;
 return {
  assistantName:row.assistant_name,
  personality:row.personality,
  customPersonality:row.custom_personality,
  language:row.language,
  locale:row.locale,
  tone:row.tone
 };
}
