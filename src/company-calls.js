import {randomUUID} from "node:crypto";

export const CALL_ROUTES=Object.freeze(["managed","twilio_custom","jarvis_outbound"]);
export const HANDOFF_MODES=Object.freeze(["warm","queue","voicemail"]);
const INTENTS=Object.freeze(["faq","callback","triage","action","human","sensitive","emergency","unknown"]);
const MAX_TEXT=2000;
const MAX_REPLY=1200;
const MAX_SUMMARY=500;

function error(status,message){return Object.assign(new Error(message),{status});}
function requiredText(value,label,max=MAX_TEXT){
 if(typeof value!=="string"||!value.trim())throw error(400,`${label} is required.`);
 const clean=value.trim();
 if(clean.length>max)throw error(400,`${label} is too long.`);
 return clean;
}
function requiredId(value,label){
 const clean=requiredText(value,label,100);
 if(!/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(clean))throw error(400,`${label} contains unsupported characters.`);
 return clean;
}
function optionalText(value,label,max){
 if(value===undefined||value===null||value==="")return "";
 return requiredText(value,label,max);
}
function timestamp(now){return new Date(now()).toISOString();}
function cleanSummary(value,reason){
 const clean=optionalText(value,"Handoff summary",MAX_SUMMARY);
 return clean||reason;
}
function keywordIntent(value){
 if(/\b(emergency|911|999|ambulance|fire department)\b/i.test(value))return "emergency";
 if(/\b(password|ssn|social security|credit card|bank account|pin number)\b/i.test(value))return "sensitive";
 if(/\b(human|person|representative|manager|someone)\b/i.test(value))return "human";
 if(/\b(callback|call me back|leave a message|take a message)\b/i.test(value))return "callback";
 return null;
}
function fallbackReply(intent){
 return {
  faq:"I can help with that. I can also connect you with a human representative.",
  callback:"I can take a message and arrange a callback.",
  triage:"I’ll identify the best person for your request.",
  action:"For your security, I need to connect you with a human representative.",
  human:"I’ll connect you with a human representative.",
  sensitive:"For your security, I need to connect you with a human representative.",
  emergency:"I can’t provide emergency assistance. Contact your local emergency service now. I can connect you with a human representative.",
  unknown:"I didn’t understand that. I can connect you with a human representative."
 }[intent]||fallbackReply("unknown");
}
function cleanModelResult(result){
 if(!result||typeof result!=="object")return {intent:"unknown",reply:"",handoff:false};
 return {
  intent:INTENTS.includes(result.intent)?result.intent:"unknown",
  reply:typeof result.reply==="string"?result.reply.trim().slice(0,MAX_REPLY):"",
  handoff:result.handoff===true,
  callbackAt:typeof result.callbackAt==="string"?result.callbackAt:null,
  summary:typeof result.summary==="string"?result.summary:null
 };
}
function publicCall(call){
 return {
  callId:call.callId,tenantId:call.tenantId,company:call.company,route:call.route,
  status:call.status,awaitingCallback:call.awaitingCallback,callbackAt:call.callbackAt,
  events:call.events.map(event=>({...event}))
 };
}
function requireAdapter(adapter,name,methods){
 if(!adapter)throw new TypeError(`${name} adapter is required.`);
 for(const method of methods)if(typeof adapter[method]!=="function")throw new TypeError(`${name} adapter must implement ${method}().`);
}

export function routeCapabilities(route){
 if(route==="managed")return {inbound:true,outbound:true,realtime:true};
 if(route==="twilio_custom")return {inbound:true,outbound:true,realtime:true};
 if(route==="jarvis_outbound")return {inbound:false,outbound:true,realtime:false};
 throw error(400,"Unsupported call route.");
}

/**
 * Provider-neutral company-call orchestration. All adapters are injected so this
 * module can be tested and run locally without network access or real calls.
 */
export function createCompanyCallService(options={}){
 const {telephony,model,humans,scheduler}=options;
 requireAdapter(telephony,"Telephony",["answer","speak","transfer","queue","voicemail","end"]);
 requireAdapter(model,"Model",["respond"]);
 requireAdapter(humans,"Human directory",["findAvailable"]);
 requireAdapter(scheduler,"Callback scheduler",["scheduleCallback"]);
 const now=options.now||(()=>new Date());
 const makeId=options.id||randomUUID;
 const defaultHandoff=options.defaultHandoff||"warm";
 const fallbackHandoff=options.fallbackHandoff||"queue";
 if(!HANDOFF_MODES.includes(defaultHandoff))throw error(400,"Unsupported default handoff mode.");
 if(!["queue","voicemail"].includes(fallbackHandoff))throw error(400,"Fallback handoff must be queue or voicemail.");
 const calls=new Map();

 function requireCall(callId,allowed=["active"]){
  const id=requiredId(callId,"Call ID");
  const call=calls.get(id);
  if(!call)throw error(404,"Call not found.");
  if(!allowed.includes(call.status))throw error(409,`Call is ${call.status}; the requested action is not allowed.`);
  return call;
 }
 function record(call,type,details={}){
  call.events.push({type,at:timestamp(now),...details});
 }
 async function speak(call,text){
  await telephony.speak({callId:call.callId,text});
  record(call,"spoken");
 }
 async function scheduleForCall(call,callbackAt,message){
  const date=new Date(callbackAt);
  if(Number.isNaN(date.getTime()))throw error(400,"Callback time must be a valid date.");
  if(date.getTime()<=new Date(now()).getTime())throw error(400,"Callback time must be in the future.");
  const cleanMessage=optionalText(message,"Callback message",1000)||"Caller requested a callback.";
  await scheduler.scheduleCallback({tenantId:call.tenantId,callId:call.callId,callbackAt:date.toISOString(),message:cleanMessage});
  call.callbackAt=date.toISOString();
  call.awaitingCallback=false;
  call.status="callback_scheduled";
  record(call,"callback_scheduled",{callbackAt:call.callbackAt});
 }
 async function handoffForCall(call,{reason="caller_requested",mode,summary}={}){
  const cleanReason=optionalText(reason,"Handoff reason",80)||"caller_requested";
  let selected=mode||defaultHandoff;
  if(!HANDOFF_MODES.includes(selected))throw error(400,"Unsupported handoff mode.");
  let human=null;
  if(selected==="warm"){
   human=await humans.findAvailable({tenantId:call.tenantId,department:call.department});
   if(!human||typeof human.id!=="string"||!human.id)selected=fallbackHandoff;
  }
  const payload={callId:call.callId,reason:cleanReason,summary:cleanSummary(summary,cleanReason)};
  try{
   if(selected==="warm"){
    await telephony.transfer({...payload,human});
    call.status="transferred";
    record(call,"human_transferred",{humanId:human.id,mode:"warm"});
   }else if(selected==="queue"){
    await telephony.queue(payload);
    call.status="queued";
    record(call,"queued",{mode:"queue"});
   }else{
    await telephony.voicemail(payload);
    call.status="voicemail";
    record(call,"voicemail",{mode:"voicemail"});
   }
  }catch(cause){
   call.status="failed";
   record(call,"handoff_failed");
   throw cause;
  }
  return publicCall(call);
 }

 async function startCall(input={}){
  const tenantId=requiredId(input.tenantId,"Tenant ID");
  const callerId=requiredId(input.callerId,"Caller ID");
  const company=requiredText(input.company,"Company",100);
  const department=optionalText(input.department,"Department",80)||"support";
  const route=input.route||"managed";
  if(!CALL_ROUTES.includes(route))throw error(400,"Unsupported call route.");
  if(!routeCapabilities(route).inbound)throw error(400,"JARVIS outbound route cannot answer inbound calls.");
  const callId=input.callId?requiredId(input.callId,"Call ID"):makeId();
  if(calls.has(callId))throw error(409,"Call ID already exists.");
  const call={callId,tenantId,callerId,company,department,route,status:"active",awaitingCallback:false,callbackAt:null,messages:[],events:[]};
  calls.set(callId,call);
  try{
   await telephony.answer({callId,tenantId,callerId,company,route});
   record(call,"answered",{route});
   await speak(call,`Hello. This is ${company}’s AI assistant. I can help with information, take a message, or connect you with a human representative.`);
   return publicCall(call);
  }catch(cause){
   call.status="failed";
   record(call,"start_failed");
   throw cause;
  }
 }

 async function handleUtterance(input={}){
  const call=requireCall(input.callId);
  const utterance=requiredText(input.text,"Utterance");
  call.messages.push({role:"user",content:utterance});
  const keyword=keywordIntent(utterance);
  let result={intent:keyword||"unknown",reply:"",handoff:false,callbackAt:null,summary:null};
  // Safety-critical requests bypass the model and use deterministic policy.
  if(!keyword||keyword==="callback"){
   const response=await model.respond({tenantId:call.tenantId,company:call.company,callId:call.callId,messages:call.messages.slice(-12)});
   result=cleanModelResult(response);
  }
  const intent=keyword||result.intent;
  const safetyIntent=["emergency","sensitive","human"].includes(intent);
  const reply=safetyIntent?fallbackReply(intent):(result.reply||fallbackReply(intent));
  call.messages.push({role:"assistant",content:reply});
  let action="replied";
  if(intent==="callback"){
   const requestedAt=input.callbackAt||result.callbackAt;
   if(requestedAt){
    await speak(call,reply);
    await scheduleForCall(call,requestedAt,input.message||result.summary);
    action="callback_scheduled";
   }else{
    call.awaitingCallback=true;
    await speak(call,reply);
    record(call,"callback_details_needed");
    action="callback_details_needed";
   }
  }else if(intent==="triage"||["action","human","sensitive","emergency"].includes(intent)||result.handoff){
   action="handoff";
   await speak(call,reply);
   await handoffForCall(call,{reason:intent,mode:input.handoffMode,summary:result.summary});
  }else{
   await speak(call,reply);
  }
  return {call:publicCall(call),intent,action};
 }

 async function handoff(input={}){
  const call=requireCall(input.callId);
  return handoffForCall(call,input);
 }

 async function scheduleCallback(input={}){
  const call=requireCall(input.callId);
  await scheduleForCall(call,input.callbackAt,input.message);
  return publicCall(call);
 }

 async function endCall(input={}){
  const call=requireCall(input.callId,["active","transferred","queued","voicemail","callback_scheduled"]);
  await telephony.end({callId:call.callId});
  call.status="ended";
  record(call,"ended");
  return publicCall(call);
 }

 function getCall(callId){
  const id=requiredId(callId,"Call ID");
  const call=calls.get(id);
  return call?publicCall(call):null;
 }

 return {startCall,handleUtterance,handoff,scheduleCallback,endCall,getCall};
}
