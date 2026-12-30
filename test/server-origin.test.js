import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {createServer} from "node:net";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));

async function availablePort(){
 const listener=createServer();
 await new Promise((resolve,reject)=>{listener.once("error",reject);listener.listen(0,"127.0.0.1",resolve);});
 const {port}=listener.address();
 await new Promise(resolve=>listener.close(resolve));
 return port;
}

async function waitForHttp(child,url){
 const deadline=Date.now()+10000;
 while(Date.now()<deadline){
  if(child.exitCode!==null)throw new Error("AETHER server exited before accepting requests.");
  try{return await fetch(url+"/health");}catch{}
  await new Promise(resolve=>setTimeout(resolve,50));
 }
 throw new Error("AETHER server did not start within 10 seconds.");
}

async function originStatuses(nodeEnv){
 const port=await availablePort(),origin=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,["src/server.js"],{
  cwd:root,
  env:{
   PATH:process.env.PATH||"",HOME:process.env.HOME||"",
   NODE_ENV:nodeEnv,PORT:String(port),
   DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
   JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",
   JWT_ISSUER:origin,JWT_AUDIENCE:"aether-ai-test",APP_ORIGIN:"https://public.example",
   CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64),JARVIS_SCHEDULER_ENABLED:"false"
  },
  stdio:["ignore","pipe","pipe"]
 });
 child.stdout.resume();
 child.stderr.resume();
 try{
  await waitForHttp(child,origin);
  const request=async requestOrigin=>fetch(origin+"/api/auth/logout",{method:"POST",headers:{Origin:requestOrigin}});
  const sameOrigin=await request(origin),configuredOrigin=await request("https://public.example"),crossOrigin=await request("https://attacker.example");
  return {sameOrigin:sameOrigin.status,configuredOrigin:configuredOrigin.status,crossOrigin:crossOrigin.status,crossOriginBody:await crossOrigin.json()};
 }finally{
  if(child.exitCode===null){const exited=once(child,"exit");child.kill("SIGKILL");await exited;}
 }
}

test("non-production same-origin mutations work behind a different public origin but cross-origin mutations stay blocked",{timeout:30000},async()=>{
 const result=await originStatuses("test");
 assert.equal(result.sameOrigin,204);
 assert.equal(result.configuredOrigin,204);
 assert.equal(result.crossOrigin,403);
 assert.deepEqual(result.crossOriginBody,{error:"Untrusted request origin."});
});

test("production mutations require the exact configured origin",{timeout:30000},async()=>{
 const result=await originStatuses("production");
 assert.equal(result.sameOrigin,403);
 assert.equal(result.configuredOrigin,204);
 assert.equal(result.crossOrigin,403);
 assert.deepEqual(result.crossOriginBody,{error:"Untrusted request origin."});
});
