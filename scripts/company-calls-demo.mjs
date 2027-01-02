import {createCompanyCallService,routeCapabilities} from "../src/company-calls.js";

const NOW="2026-12-30T12:00:00.000Z";

function runtime({human={id:"human-1",name:"Alex",department:"support"}}={}){
 const events=[];
 let sequence=0;
 const telephony={
  answer:async({callId,route})=>events.push({type:"answer",callId,route}),
  speak:async({callId,text})=>events.push({type:"speak",callId,text}),
  transfer:async({callId,human:person,reason})=>events.push({type:"transfer",callId,humanId:person.id,reason}),
  queue:async({callId,reason})=>events.push({type:"queue",callId,reason}),
  voicemail:async({callId,reason})=>events.push({type:"voicemail",callId,reason}),
  end:async({callId})=>events.push({type:"end",callId})
 };
 const model={respond:async({messages})=>{
  const text=messages.at(-1)?.content||"";
  if(/hours|open/i.test(text))return {intent:"faq",reply:"Our demo hours are 9 to 5."};
  if(/message|call me back/i.test(text))return {intent:"callback",reply:"I can arrange a callback for you."};
  if(/refund|order|price/i.test(text))return {intent:"action",reply:"I can connect you with a human for that request."};
  if(/plan|choose/i.test(text))return {intent:"triage",reply:"I’ll find the right person for your plan question."};
  return {intent:"faq",reply:"I can help with that, or connect you with a human."};
 }};
 const humans={findAvailable:async()=>human};
 const scheduler={scheduleCallback:async input=>events.push({type:"schedule",callId:input.callId,callbackAt:input.callbackAt})};
 const service=createCompanyCallService({
  telephony,model,humans,scheduler,now:()=>new Date(NOW),id:()=>`demo-call-${++sequence}`
 });
 return {service,events};
}

async function scenario(name,{route="managed",text,human,callbackAt,handoffMode}={}){
 const {service,events}=runtime({human});
 const callId=`${name}-call`;
 await service.startCall({tenantId:"demo-tenant",callerId:"demo-caller",company:"Acme Demo",department:"support",callId,route});
 let result;
 if(handoffMode)result=await service.handoff({callId,mode:handoffMode,reason:"caller_requested"});
 else result=await service.handleUtterance({callId,text,callbackAt});
 const final=await service.endCall({callId});
 return {
  scenario:name,route,
  intent:result.intent||"manual_handoff",
  action:result.action||handoffMode,
  finalStatus:final.status,
  events:events.map(event=>({...event}))
 };
}

const scenarios=[];
scenarios.push(await scenario("faq-managed",{text:"What are your hours?"}));
scenarios.push(await scenario("callback-twilio",{route:"twilio_custom",text:"Please call me back",callbackAt:"2026-12-31T18:00:00.000Z"}));
scenarios.push(await scenario("triage-warm-transfer",{text:"I need help choosing a plan"}));
scenarios.push(await scenario("human-twilio",{route:"twilio_custom",text:"I want to speak to a human"}));
scenarios.push(await scenario("refund-queue-fallback",{route:"twilio_custom",text:"I need help with a refund",human:null}));
scenarios.push(await scenario("voicemail",{handoffMode:"voicemail"}));

console.log(JSON.stringify({
 mode:"local-mock-only-no-real-calls",
 scenarios,
 jarvisOutbound:routeCapabilities("jarvis_outbound")
},null,2));
