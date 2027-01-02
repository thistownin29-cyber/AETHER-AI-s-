import {z} from "zod";
import {isDeepStrictEqual} from "node:util";
import {pool} from "./db.js";

const item=z.record(z.string(),z.unknown());
const preferencesSchema=z.object({
 layout:z.enum(["comfortable","compact"]).optional(),
 theme:z.enum(["midnight","dark","light"]).optional(),
 accent:z.enum(["mint","violet","cyan","amber"]).optional(),
 animations:z.boolean().optional(),
 sidebar:z.enum(["expanded","collapsed"]).optional(),
 widgets:z.array(z.enum(["activity","providers","projects","recent"])).max(4).optional(),
 defaultProvider:z.enum(["auto","aether","nemotron","adnyeus","openai","anthropic","gemini","openrouter"]).optional(),
 defaultModel:z.string().trim().max(100).regex(/^@?[a-zA-Z0-9._:/-]{1,100}$/).optional(),
 personality:z.enum(["friendly","professional","concise","humorous","futuristic"]).optional(),
 language:z.string().trim().max(20).regex(/^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})?$/).optional(),
 voice:z.string().trim().max(100).optional(),
 notifications:z.object({briefings:z.boolean().optional(),productUpdates:z.boolean().optional(),security:z.boolean().optional()}).strict().optional()
}).strict();
const larpSessionSchema=z.object({
 id:z.string().trim().min(1).max(100),
 name:z.string().trim().min(1).max(100),
 character:z.string().trim().min(1).max(120),
 goal:z.string().trim().min(1).max(500),
 boundaries:z.string().trim().min(1).max(500),
 safeWord:z.string().trim().min(1).max(80),
 notes:z.string().trim().max(1000).default(""),
 createdAt:z.string().datetime({offset:true}),
 updatedAt:z.string().datetime({offset:true})
}).strict();
const stateSchema=z.object({
 preferences:preferencesSchema.optional(),
 experiments:z.array(item).max(50).optional(),
 prompts:z.array(item).max(50).optional(),
 agents:z.array(item).max(50).optional(),
 workflows:z.array(item).max(50).optional(),
 codeProjects:z.array(item).max(50).optional(),
 workflowRuns:z.array(item).max(100).optional(),
 visionSessions:z.array(item).max(50).optional(),
 knowledgeSessions:z.array(item).max(50).optional(),
 audioSessions:z.array(item).max(50).optional(),
 larpSessions:z.array(larpSessionSchema).max(20).optional()
}).strict();

function unsafeKeys(value,seen=new Set()){
 if(!value||typeof value!=="object"||seen.has(value))return false;
 seen.add(value);
 if(Array.isArray(value))return value.some(item=>unsafeKeys(item,seen));
 return Object.entries(value).some(([key,nested])=>["__proto__","prototype","constructor"].includes(key)||unsafeKeys(nested,seen));
}
function validateObject(schema,value,message){
 if(unsafeKeys(value))return {error:"The account workspace contains an unsupported property."};
 const parsed=schema.safeParse(value);
 if(!parsed.success)return {error:message};
 if(unsafeKeys(parsed.data))return {error:"The account workspace contains an unsupported property."};
 const serialized=JSON.stringify(parsed.data);
 if(serialized.length>18000)return {error:"Labs workspace is too large. Remove some saved items and try again."};
 return {value:parsed.data};
}
export function validateLabsState(body){return validateObject(stateSchema,body?.state,"Labs state contains an unsupported or malformed value.");}
export function validateLabsPreferences(body){return validateObject(preferencesSchema,body?.preferences,"Personalization contains an unsupported or malformed value.");}

export async function getLabsState(req,res){
 const result=await pool.query("SELECT state,updated_at FROM labs_workspace_state WHERE user_id=$1",[req.user.id]);
 res.json({state:result.rows[0]?.state||{},updatedAt:result.rows[0]?.updated_at||null,source:"account"});
}
export async function updateLabsState(req,res){
 const validated=validateLabsState(req.body);
 if(validated.error)return res.status(400).json({error:validated.error});
 const result=await pool.query(
  "INSERT INTO labs_workspace_state(user_id,state) VALUES($1,$2::jsonb) ON CONFLICT(user_id) DO UPDATE SET state=EXCLUDED.state,updated_at=now() RETURNING state,updated_at",
  [req.user.id,JSON.stringify(validated.value)]
 );
 res.json({state:result.rows[0].state,updatedAt:result.rows[0].updated_at,source:"account"});
}
// JSONB object key order is not stable. Compare JSON values semantically so a
// harmless reorder cannot be mistaken for a concurrent edit.
const sameItem=(left,right)=>isDeepStrictEqual(left,right);
const itemKey=item=>String(item.id);
function uniqueItems(items){
 if(!items.every(item=>item&&typeof item==="object"&&!Array.isArray(item)&&(typeof item.id==="string"||typeof item.id==="number")&&String(item.id)))return false;
 return new Set(items.map(itemKey)).size===items.length;
}
// Apply only the changes made against baseItems to the latest locked state.
// This lets independent tabs add/delete different records without losing work.
export function mergeLabsCollection(currentItems,baseItems,desiredItems){
 if(![currentItems,baseItems,desiredItems].every(Array.isArray))return {error:"Labs collection must be an array.",status:400};
 if(!uniqueItems(currentItems)||!uniqueItems(baseItems)||!uniqueItems(desiredItems))return {error:"Concurrent Labs saves require collection items with unique IDs.",status:400};
 const current=new Map(currentItems.map(item=>[itemKey(item),item])),base=new Map(baseItems.map(item=>[itemKey(item),item])),desired=new Map(desiredItems.map(item=>[itemKey(item),item]));
 const deleted=new Set(),updated=new Map();
 for(const [id,baseItem] of base){
  const currentItem=current.get(id),desiredItem=desired.get(id);
  if(!desiredItem){
   if(currentItem&&!sameItem(currentItem,baseItem))return {error:"This item changed in another tab. Review the latest saved state before deleting it.",status:409};
   deleted.add(id);continue;
  }
  if(!currentItem)return {error:"This item was changed in another tab. Review the latest saved state before saving again.",status:409};
  if(!sameItem(baseItem,desiredItem)){
   if(!sameItem(currentItem,baseItem))return {error:"This item changed in another tab. Review the latest saved state before saving again.",status:409};
   updated.set(id,desiredItem);
  }else if(!sameItem(currentItem,baseItem)){
   // Keep a concurrent update when this tab did not edit the item.
   updated.set(id,currentItem);
  }
 }
 for(const [id,desiredItem] of desired){
  if(!base.has(id)&&current.has(id)&&!sameItem(current.get(id),desiredItem))return {error:"This item changed in another tab. Review the latest saved state before saving again.",status:409};
 }
 const desiredIds=new Set(desired.keys()),merged=desiredItems.map(item=>updated.get(itemKey(item))||item);
 for(const item of currentItems){const id=itemKey(item);if(!desiredIds.has(id)&&!deleted.has(id))merged.push(item);}
 return {items:merged};
}
async function updateLabsCollectionWithDiff(req,res,name,items,baseItems){
 const client=await pool.connect();
 try{
  await client.query("BEGIN");
  await client.query("INSERT INTO labs_workspace_state(user_id,state) VALUES($1,'{}'::jsonb) ON CONFLICT(user_id) DO NOTHING",[req.user.id]);
  const currentResult=await client.query("SELECT state FROM labs_workspace_state WHERE user_id=$1 FOR UPDATE",[req.user.id]);
  const currentState=currentResult.rows[0]?.state||{},currentItems=Array.isArray(currentState[name])?currentState[name]:[];
  const merged=mergeLabsCollection(currentItems,baseItems,items);
  if(merged.error){await client.query("ROLLBACK");return res.status(merged.status).json({error:merged.error});}
  if(JSON.stringify(merged.items).length>18000){await client.query("ROLLBACK");return res.status(400).json({error:"Labs collection is too large. Remove some saved items and try again."});}
  const nextState={...currentState,[name]:merged.items},validated=validateObject(stateSchema,nextState,"Labs workspace contains an unsupported or malformed value.");
  if(validated.error){await client.query("ROLLBACK");return res.status(400).json({error:validated.error});}
  const result=await client.query("UPDATE labs_workspace_state SET state=$2::jsonb,updated_at=now() WHERE user_id=$1 RETURNING state,updated_at",[req.user.id,JSON.stringify(validated.value)]);
  await client.query("COMMIT");res.json({state:result.rows[0].state,updatedAt:result.rows[0].updated_at,source:"account"});
 }catch(error){await client.query("ROLLBACK").catch(()=>{});throw error;}finally{client.release();}
}
const labsCollectionNames=new Set(["experiments","prompts","agents","workflows","codeProjects","workflowRuns","visionSessions","knowledgeSessions","audioSessions","larpSessions"]);
export function validateLabsCollection(body){
 const name=body?.collection;
 if(!Object.hasOwn(stateSchema.shape,name||"")||!labsCollectionNames.has(name))return {error:"Choose a supported Labs collection."};
 const parsed=stateSchema.shape[name].safeParse(body?.items);
 if(!parsed.success||unsafeKeys(body?.items)||unsafeKeys(parsed.data))return {error:"Labs collection contains an unsupported or malformed value."};
 if(JSON.stringify(parsed.data).length>18000)return {error:"Labs collection is too large. Remove some saved items and try again."};
 const baseItems=body?.baseItems;
 if(baseItems===undefined)return {name,items:parsed.data};
 const base=stateSchema.shape[name].safeParse(baseItems);
 if(!base.success||unsafeKeys(baseItems)||unsafeKeys(base.data))return {error:"Labs collection base contains an unsupported or malformed value."};
 return {name,items:parsed.data,baseItems:base.data};
}
export async function updateLabsCollection(req,res){
 const validated=validateLabsCollection(req.body);
 if(validated.error)return res.status(400).json({error:validated.error});
 const {name,items,baseItems}=validated;
 if(baseItems!==undefined)return updateLabsCollectionWithDiff(req,res,name,items,baseItems);
 const result=await pool.query(
  "INSERT INTO labs_workspace_state(user_id,state) VALUES($1,jsonb_build_object($2::text,$3::jsonb)) ON CONFLICT(user_id) DO UPDATE SET state=labs_workspace_state.state||jsonb_build_object($2::text,$3::jsonb),updated_at=now() RETURNING state,updated_at",
  [req.user.id,name,JSON.stringify(items)]
 );
 res.json({state:result.rows[0].state,updatedAt:result.rows[0].updated_at,source:"account"});
}
export async function updateLabsPreferences(req,res){
 const validated=validateLabsPreferences(req.body);
 if(validated.error)return res.status(400).json({error:validated.error});
 const result=await pool.query(
  "INSERT INTO labs_workspace_state(user_id,state) VALUES($1,jsonb_build_object('preferences',$2::jsonb)) ON CONFLICT(user_id) DO UPDATE SET state=labs_workspace_state.state||jsonb_build_object('preferences',$2::jsonb),updated_at=now() RETURNING state,updated_at",
  [req.user.id,JSON.stringify(validated.value)]
 );
 res.json({state:result.rows[0].state,updatedAt:result.rows[0].updated_at,source:"account"});
}
