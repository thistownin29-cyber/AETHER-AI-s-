import {chromium} from '@playwright/test';
import {randomBytes} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const base=process.env.LIVE_BASE_URL||'https://aether-ai-s.onrender.com';
const out=process.env.LIVE_STRESS_AUDIT_OUT||join(process.cwd(),'test-results','ai-stress');
const rounds=3;
const concurrency=3;
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
const page=await context.newPage();
page.setDefaultTimeout(30000);
const report={base,startedAt:new Date().toISOString(),rounds,concurrency,accountCreated:false,requests:[],consoleErrors:[],pageErrors:[],failedRequests:[],httpErrors:[],cleanup:[]};
const email=`stress-${Date.now()}-${randomBytes(6).toString('hex')}@example.com`;
const password=`Aether!${randomBytes(24).toString('base64url')}`;
page.on('console',message=>{if(message.type()==='error')report.consoleErrors.push(message.text());});
page.on('pageerror',error=>report.pageErrors.push(error.message));
page.on('requestfailed',request=>report.failedRequests.push({method:request.method(),url:request.url(),failure:request.failure()?.errorText||'unknown'}));
page.on('response',response=>{if(response.status()>=400)report.httpErrors.push({method:response.request().method(),url:response.url(),status:response.status()});});

async function cleanup(){
 if(!report.accountCreated)return;
 try{
  const data=await page.evaluate(()=>window.aetherApi('/api/conversations'));
  for(const conversation of data?.conversations||[]){
   if(typeof conversation?.id!=='string')continue;
   try{
    await page.evaluate(id=>window.aetherApi('/api/conversations/'+encodeURIComponent(id),{method:'DELETE'}),conversation.id);
    report.cleanup.push({type:'conversation',status:'deleted'});
   }catch(error){report.cleanup.push({type:'conversation',status:'failed',error:String(error.message).slice(0,240)});}
  }
 }catch(error){report.cleanup.push({type:'conversation-list',status:'failed',error:String(error.message).slice(0,240)});}
 try{
  if(await page.locator('#workspace-view').isVisible())await page.locator('#logout').click({timeout:5000});
  report.cleanup.push({type:'session',status:'logged-out'});
 }catch(error){report.cleanup.push({type:'session',status:'failed',error:String(error.message).slice(0,240)});}
}

try{
 await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:60000});
 await page.locator('#auth-view').waitFor({state:'visible',timeout:30000});
 await page.locator('#register-tab').click();
 await page.locator('#email').fill(email);
 await page.locator('#password').fill(password);
 const registration=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/auth/register'&&response.request().method()==='POST',{timeout:30000});
 await page.locator('#submit').click();
 const response=await registration;
 if(response.status()!==201)throw new Error('Registration returned HTTP '+response.status());
 report.accountCreated=true;
 await page.locator('#workspace-view').waitFor({state:'visible',timeout:30000});
 await page.screenshot({path:join(out,'stress-workspace.png'),fullPage:true});
 for(let round=1;round<=rounds;round++){
  const batch=await Promise.all(Array.from({length:concurrency},(_,index)=>page.evaluate(async({round,index})=>{
   const started=Date.now();
   try{
    const data=await window.aetherApi('/api/chat',{method:'POST',body:JSON.stringify({message:`Stress test ${round}-${index}: Reply with exactly OK.`,provider:'auto',mode:'standard'})});
    return {round,index,ok:true,status:200,latencyMs:Date.now()-started,replyLength:typeof data?.reply==='string'?data.reply.length:0,model:data?.model||null};
   }catch(error){
    return {round,index,ok:false,status:error.status||null,code:error.code||null,error:String(error.message).slice(0,240),latencyMs:Date.now()-started};
   }
  },{round,index})));
  report.requests.push(...batch);
  console.log(JSON.stringify({round,results:batch.map(item=>({index:item.index,ok:item.ok,status:item.status,latencyMs:item.latencyMs,model:item.model,error:item.error||null}))}));
  if(round<rounds)await page.waitForTimeout(5000);
 }
 await page.screenshot({path:join(out,'stress-complete.png'),fullPage:true});
}catch(error){
 report.fatal=error.message;
 console.error('Stress execution error:',error.message);
}finally{
 await cleanup();
 report.finishedAt=new Date().toISOString();
 report.summary={
  passed:report.requests.filter(item=>item.ok&&item.replyLength>0).length,
  failed:report.requests.filter(item=>!item.ok||!item.replyLength).length,
  total:report.requests.length,
  pageErrors:report.pageErrors.length,
  consoleErrors:report.consoleErrors.length,
  failedRequests:report.failedRequests.length,
  httpErrors:report.httpErrors.length,
  models:[...new Set(report.requests.map(item=>item.model).filter(Boolean))]
 };
 report.aiGenerationVerified=!report.fatal&&report.summary.total===rounds*concurrency&&report.summary.failed===0;
 report.defaultAiGenerationVerified=report.aiGenerationVerified;
 await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
 const lines=['# AETHER AI bounded stress audit','',`URL: ${base}`,`Started: ${report.startedAt}`,`Finished: ${report.finishedAt}`,'',`Configuration: ${rounds} rounds × ${concurrency} concurrent requests`,`Models: ${report.summary.models.join(', ')||'none'}`,'',`Requests: ${report.summary.passed} passed, ${report.summary.failed} failed, ${report.summary.total} total`,`Page errors: ${report.summary.pageErrors}; console errors: ${report.summary.consoleErrors}; failed requests: ${report.summary.failedRequests}; HTTP errors: ${report.summary.httpErrors}`,'',report.fatal?`Fatal error: ${report.fatal}`:'No fatal execution error.','','## Requests',''];
 for(const item of report.requests)lines.push(`- **${item.ok&&item.replyLength>0?'PASSED':'FAILED'}** round ${item.round}, request ${item.index+1}: HTTP ${item.status??'unknown'}, ${item.latencyMs} ms${item.model?' · '+item.model:''}${item.error?' — '+item.error:''}`);
 lines.push('','## Cleanup','',...(report.cleanup.length?report.cleanup.map(item=>`- ${item.type}: ${item.status}${item.error?' — '+item.error:''}`):['No cleanup attempted.']),'','A random temporary account was used. Credentials and tokens are not included in this report. The app has no account-deletion route; conversation cleanup and logout were attempted.','');
 await writeFile(join(out,'report.md'),lines.join('\n'));
 await browser.close();
 console.log(JSON.stringify(report.summary,null,2));
 console.log('Report: '+join(out,'report.md'));
 if(report.fatal||report.summary.failed||report.summary.pageErrors)process.exitCode=1;
}
