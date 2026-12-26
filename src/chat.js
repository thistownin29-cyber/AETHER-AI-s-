import {pool} from "./db.js";
import {generateReply} from "./providers.js";

const DAILY_LIMIT=50;
const MAX_HISTORY=20;
export async function chat(req,res){
 const {message,conversationId,provider="auto",model}=req.body??{};
 if(typeof message!=="string"||!message.trim()||message.length>12000)return res.status(400).json({error:"Message must contain 1–12,000 characters."});
 if(!["auto","openai","anthropic","gemini"].includes(provider))return res.status(400).json({error:"Choose Auto, OpenAI, Claude, or Gemini."});
 const client=await pool.connect();let conversation;
 try{
  await client.query("BEGIN");
  const quota=await client.query("INSERT INTO usage_daily(user_id,usage_date,requests) VALUES($1,(now() AT TIME ZONE 'UTC')::date,1) ON CONFLICT(user_id,usage_date) DO UPDATE SET requests=usage_daily.requests+1 WHERE usage_daily.requests < $2 RETURNING requests",[req.user.id,DAILY_LIMIT]);
  if(!quota.rowCount){await client.query("ROLLBACK");return res.status(429).json({error:"You've reached today's 50-message free usage limit. Please try again tomorrow."});}
  if(conversationId){const found=await client.query("SELECT id FROM conversations WHERE id=$1 AND user_id=$2 FOR UPDATE",[conversationId,req.user.id]);if(!found.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Conversation not found."});}conversation=found.rows[0];}
  else{const created=await client.query("INSERT INTO conversations(user_id,title) VALUES($1,$2) RETURNING id",[req.user.id,message.trim().slice(0,80)]);conversation=created.rows[0];}
  const history=await client.query("SELECT role,content FROM chat_messages WHERE conversation_id=$1 ORDER BY created_at DESC LIMIT $2",[conversation.id,MAX_HISTORY]);
  const messages=[...history.rows.reverse(),{role:"user",content:message.trim()}];
  await client.query("INSERT INTO chat_messages(conversation_id,role,content) VALUES($1,'user',$2)",[conversation.id,message.trim()]);
  await client.query("COMMIT");
  const answer=await generateReply(req.user.id,provider,model,[{role:"system",content:"You are AETHER, a helpful AI assistant. Be accurate, clear, and honest about uncertainty."},...messages]);
  await pool.query("INSERT INTO chat_messages(conversation_id,role,content,provider,model) VALUES($1,'assistant',$2,$3,$4)",[conversation.id,answer.text,answer.provider,answer.model]);
  await pool.query("UPDATE conversations SET updated_at=now() WHERE id=$1",[conversation.id]);
  res.json({conversationId:conversation.id,reply:answer.text,provider:answer.provider,model:answer.model,usage:{dailyLimit:DAILY_LIMIT}});
 }catch(error){if(client)await client.query("ROLLBACK").catch(()=>{});console.error("Chat request failed:",error.message);res.status(error.status||500).json({error:error.status?error.message:"AETHER couldn't complete that request. Please try again."});}
 finally{client.release();}
}
export async function listConversations(req,res){const q=await pool.query("SELECT id,title,created_at,updated_at FROM conversations WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 50",[req.user.id]);res.json({conversations:q.rows});}
export async function getConversation(req,res){const q=await pool.query("SELECT id,title,created_at FROM conversations WHERE id=$1 AND user_id=$2",[req.params.id,req.user.id]);if(!q.rowCount)return res.status(404).json({error:"Conversation not found."});const messages=await pool.query("SELECT id,role,content,provider,model,created_at FROM chat_messages WHERE conversation_id=$1 ORDER BY created_at",[req.params.id]);res.json({conversation:q.rows[0],messages:messages.rows});}
export async function deleteConversation(req,res){const q=await pool.query("DELETE FROM conversations WHERE id=$1 AND user_id=$2",[req.params.id,req.user.id]);if(!q.rowCount)return res.status(404).json({error:"Conversation not found."});res.status(204).end();}
export async function usage(req,res){const q=await pool.query("SELECT requests FROM usage_daily WHERE user_id=$1 AND usage_date=(now() AT TIME ZONE 'UTC')::date",[req.user.id]);res.json({used:q.rows[0]?.requests??0,dailyLimit:DAILY_LIMIT,remaining:Math.max(0,DAILY_LIMIT-(q.rows[0]?.requests??0))});}
