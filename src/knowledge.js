import {z} from "zod";
import {pool} from "./db.js";

const noteSchema=z.object({
 title:z.string().trim().min(1).max(100),
 content:z.string().trim().min(1).max(8000)
}).strict();
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function listKnowledge(req,res){
 const result=await pool.query(
  "SELECT id,title,content,created_at,updated_at FROM knowledge_notes WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 200",
  [req.user.id]
 );
 res.json({notes:result.rows});
}
export async function createKnowledge(req,res){
 const parsed=noteSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:"Enter a title (up to 100 characters) and note content (up to 8,000 characters)."});
 const {title,content}=parsed.data;
 const result=await pool.query(
  "INSERT INTO knowledge_notes(user_id,title,content) VALUES($1,$2,$3) RETURNING id,title,content,created_at,updated_at",
  [req.user.id,title,content]
 );
 res.status(201).json({note:result.rows[0]});
}
export async function updateKnowledge(req,res){
 if(!UUID_RE.test(req.params.id))return res.status(400).json({error:"Invalid note ID."});
 const parsed=noteSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:"Enter a title (up to 100 characters) and note content (up to 8,000 characters)."});
 const {title,content}=parsed.data;
 const result=await pool.query(
  "UPDATE knowledge_notes SET title=$1,content=$2,updated_at=now() WHERE id=$3 AND user_id=$4 RETURNING id,title,content,created_at,updated_at",
  [title,content,req.params.id,req.user.id]
 );
 if(!result.rowCount)return res.status(404).json({error:"Knowledge note not found."});
 res.json({note:result.rows[0]});
}

export async function deleteKnowledge(req,res){
 if(!UUID_RE.test(req.params.id))return res.status(400).json({error:"Invalid note ID."});
 const result=await pool.query("DELETE FROM knowledge_notes WHERE id=$1 AND user_id=$2",[req.params.id,req.user.id]);
 if(!result.rowCount)return res.status(404).json({error:"Knowledge note not found."});
 res.status(204).end();
}


export async function getKnowledgePreferences(req,res){
 const result=await pool.query("SELECT enabled FROM knowledge_preferences WHERE user_id=$1",[req.user.id]);
 res.json({enabled:result.rows[0]?.enabled===true});
}
export async function updateKnowledgePreferences(req,res){
 const enabled=req.body?.enabled;
 if(typeof enabled!=="boolean")return res.status(400).json({error:"Choose whether AETHER may use your Knowledge Vault in AI chats."});
 const result=await pool.query(
  "INSERT INTO knowledge_preferences(user_id,enabled) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET enabled=EXCLUDED.enabled,updated_at=now() RETURNING enabled",
  [req.user.id,enabled]
 );
 res.json({enabled:result.rows[0].enabled});
}
