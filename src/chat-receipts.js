import {randomUUID} from "node:crypto";
import {pool} from "./db.js";
import {normalizeIdempotencyKey} from "./platform-utils.js";

const PROCESSING_LEASE_SECONDS=1800;

function receiptError(message,code,status=409){
 return Object.assign(new Error(message),{status,code});
}

export function newIdempotencyKey(value){
 if(value===undefined||value===null||value==="")return randomUUID();
 const key=normalizeIdempotencyKey(value);
 if(!key)throw receiptError("Idempotency-Key must contain 8–200 letters, numbers, dots, underscores, colons, or hyphens.","IDEMPOTENCY_KEY_INVALID",400);
 return key;
}

export async function claimChatReceipt({userId,key,requestHash},db=pool){
 const inserted=await db.query(`INSERT INTO chat_request_receipts(user_id,idempotency_key,request_hash,status)
  VALUES($1,$2,$3,'processing') ON CONFLICT(user_id,idempotency_key) DO NOTHING RETURNING user_id,idempotency_key,request_hash,status`,[userId,key,requestHash]);
 if(inserted.rowCount)return {action:"process",key,requestHash};
 for(let attempt=0;attempt<3;attempt++){
  const found=await db.query("SELECT user_id,idempotency_key,request_hash,status,response_json,updated_at FROM chat_request_receipts WHERE user_id=$1 AND idempotency_key=$2",[userId,key]);
  const receipt=found.rows[0];
  if(!receipt)throw receiptError("The chat request receipt could not be loaded. Try again.","IDEMPOTENCY_CLAIM_FAILED",500);
  if(receipt.request_hash!==requestHash)throw receiptError("This idempotency key was already used for a different chat request.","IDEMPOTENCY_CONFLICT");
  if(receipt.status==="completed"){
   if(!receipt.response_json||typeof receipt.response_json!=="object")throw receiptError("The saved chat response is unreadable. Start a new request.","IDEMPOTENCY_RESPONSE_INVALID",500);
   return {action:"replay",key,requestHash,response:receipt.response_json};
  }
  if(receipt.status==="failed"){
   const claimed=await db.query(`UPDATE chat_request_receipts SET status='processing',error_code=NULL,updated_at=now(),completed_at=NULL
    WHERE user_id=$1 AND idempotency_key=$2 AND request_hash=$3 AND status='failed' RETURNING user_id`,[userId,key,requestHash]);
   if(claimed.rowCount)return {action:"process"};
   continue;
  }
  const reclaimed=await db.query(`UPDATE chat_request_receipts SET updated_at=now()
   WHERE user_id=$1 AND idempotency_key=$2 AND request_hash=$3 AND status='processing' AND updated_at<now()-interval '${PROCESSING_LEASE_SECONDS} seconds' RETURNING user_id`,[userId,key,requestHash]);
  if(reclaimed.rowCount)return {action:"process"};
  throw receiptError("This chat request is already processing. Retry the saved message shortly.","IDEMPOTENCY_IN_PROGRESS");
 }
 throw receiptError("This chat request is already processing. Retry the saved message shortly.","IDEMPOTENCY_IN_PROGRESS");
}

export async function completeChatReceipt({userId,key,requestHash,response},db=pool){
 const result=await db.query(`UPDATE chat_request_receipts SET status='completed',response_json=$4,error_code=NULL,updated_at=now(),completed_at=now()
  WHERE user_id=$1 AND idempotency_key=$2 AND request_hash=$3 AND status='processing' RETURNING user_id`,[userId,key,requestHash,JSON.stringify(response)]);
 if(!result.rowCount)throw Object.assign(new Error("The chat request receipt is no longer active."),{status:409,code:"IDEMPOTENCY_RECEIPT_EXPIRED"});
}

export async function failChatReceipt({userId,key,requestHash,errorCode=null},db=pool){
 await db.query(`UPDATE chat_request_receipts SET status='failed',error_code=$4,updated_at=now(),completed_at=NULL
  WHERE user_id=$1 AND idempotency_key=$2 AND request_hash=$3 AND status='processing'`,[userId,key,requestHash,errorCode]);
}
