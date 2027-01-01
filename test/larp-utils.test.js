import test from "node:test";
import assert from "node:assert/strict";
import {buildLarpPrompt,normalizeLarpSession,validateLarpSession} from "../public/larp-utils.js";

const timestamp="2026-12-30T12:00:00.000Z";
const session={id:"session-1",name:"Night market",character:"A fictional courier",goal:"Deliver a letter",boundaries:"No touching; pause on request",safeWord:"Pause",notes:"Original scene",createdAt:timestamp,updatedAt:timestamp};

test("LARP prompt building keeps the selected concept and consent labels",()=>{
 const result=buildLarpPrompt({persona:"founder",format:"short video",scenario:"a fictional creative studio"});
 assert.match(result.prompt,/fictional short video/);
 assert.match(result.prompt,/founder persona/);
 assert.match(result.prompt,/fictional creative studio/);
 assert.match(result.prompt,/AI-generated \/ parody/);
 assert.match(result.prompt,/consensual likenesses/);
});

test("LARP prompt building rejects impersonation and unverified claims",()=>{
 for(const scenario of ["impersonate a real person without permission","guaranteed wealth","a scam"])
  assert.match(buildLarpPrompt({scenario}).error,/fictional, consensual/);
});

test("LARP session validation trims valid records without changing their meaning",()=>{
 const result=validateLarpSession({...session,name:"  Night market  ",notes:"  Original scene  "});
 assert.equal(result.error,undefined);
 assert.equal(result.value.name,"Night market");
 assert.equal(result.value.notes,"Original scene");
 assert.deepEqual(normalizeLarpSession(session),session);
});

test("LARP session validation rejects missing, oversized, and malformed fields",()=>{
 assert.match(validateLarpSession({...session,name:""}).error,/Complete the session/);
 assert.match(validateLarpSession({...session,name:"x".repeat(101)}).error,/too long/);
 assert.match(validateLarpSession({...session,createdAt:"not-a-date"}).error,/valid dates/);
 assert.match(validateLarpSession({...session,notes:42}).error,/must be text/);
});
