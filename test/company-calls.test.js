import test from "node:test";
import assert from "node:assert/strict";
import {createCompanyCallService,routeCapabilities} from "../src/company-calls.js";

const NOW="2026-12-30T12:00:00.000Z";

function harness({modelResult={intent:"faq",reply:"Our hours are 9 to 5."},human={id:"human-1",name:"Alex",department:"support"},serviceOptions={}}={}){
 const events=[];
 let modelCalls=0;
 const telephony={
  answer:async input=>events.push({type:"answer",input}),
  speak:async input=>events.push({type:"speak",text:input.text}),
  transfer:async input=>events.push({type:"transfer",input}),
  queue:async input=>events.push({type:"queue",input}),
  voicemail:async input=>events.push({type:"voicemail",input}),
  end:async input=>events.push({type:"end",input})
 };
 const model={respond:async input=>{modelCalls++;events.push({type:"model",input});return modelResult;}};
 const humans={findAvailable:async()=>human};
 const scheduler={scheduleCallback:async input=>events.push({type:"schedule",input})};
 const service=createCompanyCallService({telephony,model,humans,scheduler,now:()=>new Date(NOW),id:()=>"call-1",...serviceOptions});
 return {service,events,modelCalls:()=>modelCalls};
}

async function start(service,route="managed"){
 return service.startCall({tenantId:"tenant-1",callerId:"caller-1",company:"Acme",callId:"call-1",route});
}

test("route capabilities distinguish inbound providers from JARVIS outbound calls",()=>{
 assert.deepEqual(routeCapabilities("managed"),{inbound:true,outbound:true,realtime:true});
 assert.deepEqual(routeCapabilities("twilio_custom"),{inbound:true,outbound:true,realtime:true});
 assert.deepEqual(routeCapabilities("jarvis_outbound"),{inbound:false,outbound:true,realtime:false});
 assert.throws(()=>routeCapabilities("unknown"),/Unsupported call route/);
});

test("JARVIS outbound route cannot be used as an inbound call route",async()=>{
 const {service}=harness();
 await assert.rejects(start(service,"jarvis_outbound"),/cannot answer inbound calls/);
});

test("FAQ turns stay active and use the injected model response",async()=>{
 const {service,events}=harness();
 await start(service);
 const result=await service.handleUtterance({callId:"call-1",text:"What are your hours?"});
 assert.equal(result.intent,"faq");
 assert.equal(result.action,"replied");
 assert.equal(result.call.status,"active");
 assert.equal(events.at(-1).text,"Our hours are 9 to 5.");
});

test("requesting a human triggers a warm transfer without calling the model",async()=>{
 const {service,events,modelCalls}=harness();
 await start(service);
 const result=await service.handleUtterance({callId:"call-1",text:"Please speak to a human"});
 assert.equal(result.intent,"human");
 assert.equal(result.action,"handoff");
 assert.equal(result.call.status,"transferred");
 assert.equal(modelCalls(),0);
 const transfer=events.find(event=>event.type==="transfer");
 assert.equal(transfer.input.human.id,"human-1");
 assert.equal(transfer.input.reason,"human");
 assert.equal(JSON.stringify(events).includes("Please speak to a human"),false);
});

test("an unavailable warm-transfer target falls back to a queue",async()=>{
 const {service,events}=harness({human:null,modelResult:{intent:"action",reply:"I can connect you for a refund."}});
 await start(service);
 const result=await service.handleUtterance({callId:"call-1",text:"I need help with a refund"});
 assert.equal(result.call.status,"queued");
 assert.equal(events.some(event=>event.type==="queue"),true);
 assert.equal(events.some(event=>event.type==="transfer"),false);
});

test("voicemail is an explicit handoff mode",async()=>{
 const {service,events}=harness();
 await start(service);
 const result=await service.handoff({callId:"call-1",mode:"voicemail",reason:"caller_requested"});
 assert.equal(result.status,"voicemail");
 assert.equal(events.some(event=>event.type==="voicemail"),true);
});

test("callback requests can schedule a future callback through the injected scheduler",async()=>{
 const {service,events}=harness({modelResult:{intent:"callback",reply:"I can arrange that callback."}});
 await start(service);
 const result=await service.handleUtterance({callId:"call-1",text:"Please call me back",callbackAt:"2026-12-31T18:00:00.000Z"});
 assert.equal(result.action,"callback_scheduled");
 assert.equal(result.call.status,"callback_scheduled");
 assert.equal(result.call.callbackAt,"2026-12-31T18:00:00.000Z");
 assert.equal(events.some(event=>event.type==="schedule"),true);
});

test("callback requests without a time ask for details and keep the call active",async()=>{
 const {service}=harness({modelResult:{intent:"callback",reply:"I can take a message."}});
 await start(service);
 const result=await service.handleUtterance({callId:"call-1",text:"Please leave a message"});
 assert.equal(result.action,"callback_details_needed");
 assert.equal(result.call.awaitingCallback,true);
 assert.equal(result.call.status,"active");
});

test("past callback times are rejected",async()=>{
 const {service}=harness();
 await start(service);
 await assert.rejects(service.scheduleCallback({callId:"call-1",callbackAt:"2026-12-30T11:00:00.000Z"}),/must be in the future/);
});

test("emergency language bypasses the model and uses a safety escalation",async()=>{
 const {service,modelCalls}=harness();
 await start(service);
 const result=await service.handleUtterance({callId:"call-1",text:"This is an emergency, call 911"});
 assert.equal(result.intent,"emergency");
 assert.equal(modelCalls(),0);
 assert.match(result.call.events.at(-2).type,/spoken/);
 assert.equal(result.call.status,"transferred");
});

test("invalid model output falls back to a safe clarification",async()=>{
 const {service}=harness({modelResult:null});
 await start(service);
 const result=await service.handleUtterance({callId:"call-1",text:"hello"});
 assert.equal(result.intent,"unknown");
 assert.equal(result.call.status,"active");
 assert.match(result.call.events.at(-1).type,/spoken/);
});
