import test from "node:test";
import assert from "node:assert/strict";
import {isAuditPassed,isExpectedAuthConsoleError,isExpectedAuthResponse,isHealthy,urlPath} from "../scripts/audit-utils.mjs";

const healthy={status:200,body:{status:"ok",database:"connected"}};

function response({path="/api/auth/refresh",method="POST",status=401}={}){
 return {
  status:()=>status,
  url:()=>`https://example.com${path}`,
  request:()=>({method:()=>method})
 };
}

function consoleMessage({path="/api/auth/refresh",status=401,type="error"}={}){
 return {
  type:()=>type,
  text:()=>`Failed to load resource: the server responded with a status of ${status} (Unauthorized)`,
  location:()=>({url:`https://example.com${path}`})
 };
}

function report(overrides={}){
 return {
  health:healthy,
  checks:[{status:"passed"}],
  cleanup:[{status:"deleted"}],
  summary:{failed:0,blocked:0,consoleErrors:0,pageErrors:0,failedRequests:0,httpErrors:0},
  aiGenerationVerified:true,
  ...overrides
 };
}

test("health requires HTTP 200 and a connected database",()=>{
 assert.equal(isHealthy(healthy),true);
 assert.equal(isHealthy({status:503,body:{status:"unavailable"}}),false);
 assert.equal(isHealthy({status:200,body:{status:"ok",database:"disconnected"}}),false);
 assert.equal(isHealthy(null),false);
});

test("only the active expected auth response is exempt",()=>{
 const expected={path:"/api/auth/refresh",method:"POST",status:401};
 assert.equal(isExpectedAuthResponse(response(),expected,true),true);
 assert.equal(isExpectedAuthResponse(response(),expected,false),false);
 assert.equal(isExpectedAuthResponse(response({status:500}),expected,true),false);
 assert.equal(isExpectedAuthResponse(response({method:"GET"}),expected,true),false);
 assert.equal(isExpectedAuthResponse(response({path:"/api/auth/login"}),expected,true),false);
 assert.equal(urlPath("not a url"),"");
});

test("only the expected auth resource console error is exempt",()=>{
 const expected={path:"/api/auth/refresh",status:401};
 assert.equal(isExpectedAuthConsoleError(consoleMessage(),expected),true);
 assert.equal(isExpectedAuthConsoleError(consoleMessage({path:"/api/auth/login"}),expected),false);
 assert.equal(isExpectedAuthConsoleError(consoleMessage({status:500}),expected),false);
 assert.equal(isExpectedAuthConsoleError(consoleMessage({type:"warning"}),expected),false);
});

test("audit pass requires health, clean checks, and required AI proof",()=>{
 assert.equal(isAuditPassed(report(),{requireAi:true}),true);
 assert.equal(isAuditPassed(report({aiGenerationVerified:false}),{requireAi:true}),false);
 assert.equal(isAuditPassed(report({aiGenerationVerified:false}),{requireAi:false}),true);
 assert.equal(isAuditPassed(report({health:{status:503,body:{status:"unavailable"}}}),{requireAi:true}),false);
 assert.equal(isAuditPassed(report({checks:[{status:"blocked"}]}),{requireAi:true}),false);
 assert.equal(isAuditPassed(report({fatal:"registration failed"}),{requireAi:true}),false);
});

test("unexpected errors and failed cleanup prevent a passing audit",()=>{
 for(const key of ["consoleErrors","pageErrors","failedRequests","httpErrors","failed","blocked"]){
  assert.equal(isAuditPassed(report({summary:{failed:0,blocked:0,consoleErrors:0,pageErrors:0,failedRequests:0,httpErrors:0,[key]:1}}),{requireAi:true}),false,key);
 }
 assert.equal(isAuditPassed(report({cleanup:[{status:"failed"}]}),{requireAi:true}),false);
});
