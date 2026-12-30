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

test("authentication database failures return safe JSON and leave the server alive",{timeout:30000},async()=>{
 const port=await availablePort(),origin=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,["src/server.js"],{
  cwd:root,
  env:{
   PATH:process.env.PATH||"",HOME:process.env.HOME||"",
   NODE_ENV:"test",PORT:String(port),
   DATABASE_URL:"postgresql://aether:aether@127.0.0.1:1/aether",
   JWT_SECRET:"test-only-jwt-secret-with-at-least-32-characters",
   JWT_ISSUER:origin,JWT_AUDIENCE:"aether-ai-test",APP_ORIGIN:origin,
   CREDENTIAL_ENCRYPTION_KEY:"0".repeat(64),JARVIS_SCHEDULER_ENABLED:"false"
  },
  stdio:["ignore","pipe","pipe"]
 });
 // Keep output bounded and never print environment values or request bodies.
 let stderr="";
 child.stdout.resume();
 child.stderr.on("data",chunk=>{stderr=(stderr+chunk.toString()).slice(-16000);});
 try{
  await waitForHttp(child,origin);
  const post=async(path,cookie=false)=>{
   const response=await fetch(origin+path,{
    method:"POST",
    headers:{Origin:origin,"Content-Type":"application/json",...(cookie?{Cookie:"aether_refresh=test-refresh-token"}:{})},
    body:JSON.stringify(path.includes("login")||path.includes("register")?{email:"person@example.com",password:"a-secure-test-password"}:{})
   });
   return {status:response.status,body:await response.json()};
  };
  for(const [path,cookie] of [["/api/auth/register",false],["/api/auth/login",false],["/api/auth/refresh",true],["/api/auth/logout",true]]){
   const result=await post(path,cookie);
   assert.equal(result.status,500,path+" should return a safe server error");
   assert.deepEqual(result.body,{error:"Internal server error."},path+" should not expose database details");
  }
  const health=await fetch(origin+"/health");
  assert.equal(health.status,503);
  assert.deepEqual(await health.json(),{status:"unavailable"});
  const logDeadline=Date.now()+2000;
  while(!stderr.includes("Health check database query failed")&&Date.now()<logDeadline)await new Promise(resolve=>setTimeout(resolve,25));
  assert.match(stderr,/Health check database query failed/);
  assert.match(stderr,/ECONNREFUSED/);
  assert.equal(stderr.includes("aether:aether"),false,"Health logs must not expose database credentials");
  assert.equal(child.exitCode,null,"The server must remain alive after database errors.");
 }finally{
  if(child.exitCode===null){const exited=once(child,"exit");child.kill("SIGKILL");await exited;}
 }
});
