import {chromium} from '@playwright/test';
import {randomBytes} from 'node:crypto';
import {mkdir,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createAuthErrorClassifier,isAuditPassed,isExpectedAuthResponse,isHealthy,urlPath} from './audit-utils.mjs';

const base=process.env.LIVE_BASE_URL||'https://aether-ai-s.onrender.com';
const auditModel=process.env.LIVE_AUTH_AUDIT_MODEL?.trim()||null;
const out=process.env.LIVE_AUTH_AUDIT_OUT||join(process.cwd(),'test-results','live-auth-audit');
const viewports={desktop:{width:1440,height:1000},tablet:{width:834,height:1112},mobile:{width:390,height:844}};
await mkdir(out,{recursive:true});

const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});
const report={base,modelOverride:auditModel,startedAt:new Date().toISOString(),accountCreated:false,health:null,inference:null,checks:[],consoleErrors:[],expectedConsoleErrors:[],pageErrors:[],failedRequests:[],expectedFailedRequests:[],httpErrors:[],expectedHttpErrors:[],cleanup:[]};
let context,page,currentViewport='desktop',email,password,registered=false,conversationId=null,awaitingInitialRefresh=false;
const authErrors=createAuthErrorClassifier();

function assert(value,message){if(!value)throw new Error(message);}
async function screenshot(name){if(!page)return;await page.screenshot({path:join(out,name),fullPage:true});}
async function check(viewport,name,fn){
 currentViewport=viewport;
 try{
  const details=await fn();
  report.checks.push({viewport:currentViewport,name,status:'passed',details});
 }catch(error){
  const status=error.auditStatus==='blocked'?'blocked':'failed';
  report.checks.push({viewport:currentViewport,name,status,error:error.message,...(error.details?{details:error.details}:{})});
  try{await screenshot(`live-auth-${currentViewport}-${status==='blocked'?'blocked':'failure'}.png`);}catch{}
 }
}
async function responseError(response){
 const data=await response.json().catch(()=>null);
 return data?.error||`HTTP ${response.status()}`;
}
function expectedRefreshResponse(response){
 const expected={path:'/api/auth/refresh',method:'POST',status:401};
 const isRefresh=urlPath(response.url())===expected.path&&response.request().method()===expected.method;
 if(!isRefresh)return false;
 const matches=isExpectedAuthResponse(response,expected,awaitingInitialRefresh);
 // Only the first refresh in the fresh signed-out context is expected to be 401.
 awaitingInitialRefresh=false;
 return matches;
}
function blockedProviderError(response,data){
 const code=String(data?.code||'');
 const upstreamStatus=Number(data?.upstreamStatus);
 if(['AETHER_CORE_MODEL_UNAVAILABLE','AETHER_CORE_UNREACHABLE','AETHER_CORE_NOT_CONFIGURED'].includes(code))return true;
 if(code==='AETHER_CORE_UPSTREAM_ERROR'&&[401,402,403,408,409,410,429,500,502,503,504].includes(upstreamStatus))return true;
 // The previous server version did not expose structured upstream metadata.
 return response.status()===502&&/upstream HTTP 410|HTTP 410/.test(String(data?.error||''));
}
function blockedError(message,details){
 const error=new Error(message);
 error.auditStatus='blocked';
 error.details=details;
 return error;
}
async function layout(){
 return page.evaluate(()=>({
  innerWidth,
  scrollWidth:document.documentElement.scrollWidth,
  overflow:document.documentElement.scrollWidth>innerWidth+1,
  overflowingElements:document.documentElement.scrollWidth>innerWidth+1?[...document.querySelectorAll('body *')].map(el=>{const r=el.getBoundingClientRect();return {tag:el.tagName,id:el.id,className:String(el.className||''),left:Math.round(r.left),right:Math.round(r.right),width:Math.round(r.width)};}).filter(el=>el.right>innerWidth+1||el.left < -1).slice(0,20):[],
  brokenImages:[...document.images].filter(image=>{const r=image.getBoundingClientRect();return r.width>0&&r.height>0&&image.complete&&image.naturalWidth===0;}).map(image=>image.currentSrc||image.src),
  workspaceVisible:!!document.querySelector('#workspace-view')&&!document.querySelector('#workspace-view').classList.contains('hidden'),
  authVisible:!!document.querySelector('#auth-view')&&!document.querySelector('#auth-view').classList.contains('hidden')
 }));
}
async function waitForWorkspace(){
 await page.locator('#workspace-view').waitFor({state:'visible',timeout:30000});
 await page.locator('#account-email').waitFor({state:'visible',timeout:30000});
}
async function captureInferenceStatus(){
 try{
  const result=await page.evaluate(async()=>{
   try{
    if(typeof window.aetherApi!=='function')throw new Error('Authenticated API helper is unavailable.');
    return {httpStatus:200,body:await window.aetherApi('/api/aether/status')};
   }catch(error){return {httpStatus:error.status||null,body:{error:error.message,code:error.code}};}
  });
  const source=result.body&&typeof result.body==='object'?result.body:{};
  // Whitelist non-secret diagnostics; never record the model URL or bearer token.
  report.inference={httpStatus:result.httpStatus,configured:source.configured,model:source.model,configuredModel:source.configuredModel,modelFallback:source.modelFallback,mode:source.mode,reachable:source.reachable,reason:source.reason,upstreamHttpStatus:source.httpStatus,setupRequired:source.setupRequired,error:source.error||null};
 }catch(error){report.inference={error:error.message};}
}
async function openDrawer(){
 if(!await page.evaluate(()=>matchMedia('(max-width: 850px)').matches))return;
 const drawer=page.locator('#chat-sidebar');
 if(!await drawer.evaluate(el=>el.classList.contains('drawer-open')))await page.locator('#sidebar-toggle').click();
}
async function openSection(section){
 await openDrawer();
 await page.locator(`#chat-sidebar [data-section="${section}"]`).first().click();
 await page.locator(`#${section}`).waitFor({state:'visible',timeout:30000});
}
async function logout(){
 if(await page.locator('#workspace-view').isVisible())await page.locator('#logout').click();
 await page.locator('#auth-view').waitFor({state:'visible',timeout:30000});
}

try{
 context=await browser.newContext({viewport:viewports.desktop,reducedMotion:'reduce'});
 page=await context.newPage();
 page.setDefaultTimeout(30000);
 page.on('framenavigated',frame=>{if(frame===page.mainFrame())authErrors.navigated();});
 page.on('console',message=>{
  if(message.type()!=='error')return;
  const item={viewport:currentViewport,text:message.text(),location:message.location()};
  if(authErrors.console(message))report.expectedConsoleErrors.push(item);
  else report.consoleErrors.push(item);
 });
 page.on('pageerror',error=>report.pageErrors.push({viewport:currentViewport,text:error.message}));
 page.on('requestfailed',request=>{
  const item={viewport:currentViewport,method:request.method(),url:request.url(),failure:request.failure()?.errorText||'unknown'};
  if(item.failure==='net::ERR_ABORTED')report.expectedFailedRequests.push(item);
  else report.failedRequests.push(item);
 });
 // A signed-out visitor is expected to receive 401 from the initial refresh.
 // Session-restoration checks below still fail if an authenticated refresh fails.
 page.on('response',response=>{
  const expected=expectedRefreshResponse(response);
  authErrors.response(response,expected);
  if(response.status()<400)return;
  const item={viewport:currentViewport,method:response.request().method(),url:response.url(),status:response.status()};
  if(expected)report.expectedHttpErrors.push(item);
  else report.httpErrors.push(item);
 });

 const health=await context.request.get(base+'/health',{timeout:60000});
 const healthBody=await health.json().catch(()=>null);
 report.health={status:health.status(),body:healthBody};
 await check('desktop','health endpoint reports a connected database',async()=>{
  assert(isHealthy(report.health),`health returned HTTP ${health.status()}: ${JSON.stringify(healthBody)}`);
  return {httpStatus:health.status(),body:healthBody};
 });

 // Credentials are generated in this process and are never written to the report or logs.
 email=`live-auth-${Date.now()}-${randomBytes(6).toString('hex')}@example.com`;
 password=`Aether!${randomBytes(24).toString('base64url')}`;
 awaitingInitialRefresh=true;
 await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:60000});
 await page.locator('#auth-view').waitFor({state:'visible',timeout:30000});
 await page.locator('#register-tab').click();
 await page.locator('#email').fill(email);
 await page.locator('#password').fill(password);
 await check('desktop','temporary account registration opens the authenticated workspace',async()=>{
  const responsePromise=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/auth/register'&&response.request().method()==='POST',{timeout:30000});
  await page.locator('#submit').click();
  const response=await responsePromise;
  assert(response.status()===201,`registration returned HTTP ${response.status()}: ${await responseError(response)}`);
  registered=true;report.accountCreated=true;
  await waitForWorkspace();
  await screenshot('live-auth-desktop-workspace.png');
  return {httpStatus:response.status(),workspaceVisible:true};
 });

 if(registered){
  await captureInferenceStatus();
  await check('desktop','refresh cookie restores the authenticated session after reload',async()=>{
   await page.reload({waitUntil:'domcontentloaded',timeout:60000});
   await waitForWorkspace();
   const state=await layout();
   assert(state.workspaceVisible&&!state.authVisible,'workspace did not restore after reload');
   return {workspaceVisible:state.workspaceVisible};
  });

  for(const [name,viewport] of Object.entries(viewports)){
   currentViewport=name;
   await page.setViewportSize(viewport);
   await page.waitForTimeout(300);
   await check(name,'dashboard, chat navigation, and new-chat buttons work without overflow',async()=>{
    await openSection('dashboard-section');
    const dashboard=await layout();
    assert(dashboard.workspaceVisible,'workspace closed after opening Dashboard');
    assert(!dashboard.overflow,`dashboard horizontal overflow: ${JSON.stringify(dashboard.overflowingElements)}`);
    assert(dashboard.brokenImages.length===0,`dashboard broken images: ${dashboard.brokenImages.join(', ')}`);
    await screenshot(`live-auth-${name}-dashboard.png`);
    await openSection('chat-section');
    const chat=await layout();
    assert(!chat.overflow,`chat horizontal overflow: ${JSON.stringify(chat.overflowingElements)}`);
    assert(chat.brokenImages.length===0,`chat broken images: ${chat.brokenImages.join(', ')}`);
    await screenshot(`live-auth-${name}-chat.png`);
    const mobileNewChat=page.locator('#mobile-new-chat');
    if(await mobileNewChat.isVisible()){
     await mobileNewChat.click();
    }else{
     await openDrawer();
     await page.locator('#new-chat').click();
     if(await page.locator('#chat-sidebar').evaluate(el=>el.classList.contains('drawer-open')))await page.locator('#sidebar-close').click();
    }
    await page.locator('#chat-input').waitFor({state:'visible'});
    return {dashboardOverflow:dashboard.overflow,chatOverflow:chat.overflow,brokenImages:dashboard.brokenImages.concat(chat.brokenImages)};
   });
  }

  currentViewport='desktop';
  await page.setViewportSize(viewports.desktop);
  await openSection('chat-section');
  if(auditModel){
   const modelInput=page.locator('#model-id');
   if(await modelInput.isVisible())await modelInput.fill(auditModel);
   else await modelInput.evaluate((element,model)=>{element.value=model;element.dispatchEvent(new Event('input',{bubbles:true}));},auditModel);
  }
  await check('desktop','AI chat returns a generated response',async()=>{
   if(auditModel)assert(await page.locator('#model-id').inputValue()===auditModel,'model override was cleared before sending; refusing to test the wrong model');
   await page.locator('#chat-input').fill('Reply with a short confirmation that the live audit chat is working.');
   const responsePromise=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/chat'&&response.request().method()==='POST',{timeout:120000});
   await page.locator('#send-chat').click();
   const response=await responsePromise;
   const data=await response.json().catch(()=>null);
   conversationId=typeof data?.conversationId==='string'?data.conversationId:null;
   if(!response.ok()){
    const details={httpStatus:response.status(),upstreamStatus:Number(data?.upstreamStatus)||null,code:data?.code||null,modelOverride:auditModel};
    const message=`AI request returned HTTP ${response.status()}: ${data?.error||'unreadable response'}`;
    if(blockedProviderError(response,data))throw blockedError(message,details);
    throw new Error(message);
   }
   assert(typeof data?.reply==='string'&&data.reply.trim(),'AI response did not contain a non-empty reply');
   assert(typeof conversationId==='string'&&conversationId.length>0,'AI response did not include a conversation ID');
   await page.locator('#chat-messages .chat-message.assistant').last().waitFor({state:'visible',timeout:30000});
   await screenshot('live-auth-desktop-ai-chat.png');
   return {httpStatus:response.status(),conversationCreated:Boolean(conversationId),replyLength:data.reply.length,modelOverride:auditModel,responseModel:data.model||null};
  });

  if(conversationId){
   await check('desktop','generated test conversation can be deleted',async()=>{
    const result=await page.evaluate(async id=>{try{await window.aetherApi('/api/conversations/'+encodeURIComponent(id),{method:'DELETE'});return 'deleted';}catch(error){return error.message;}},conversationId);
    assert(result==='deleted',`conversation cleanup failed: ${result}`);
    report.cleanup.push({type:'conversation',status:'deleted'});
    conversationId=null;
    return {status:'deleted'};
   });
  }

  await check('desktop','logout returns to the signed-out shell',async()=>{
   await logout();
   const state=await layout();
   assert(state.authVisible&&!state.workspaceVisible,'signed-out shell is not visible after logout');
   await screenshot('live-auth-desktop-logged-out.png');
   return {authVisible:state.authVisible};
  });

  await check('desktop','sign-in with the test account restores the workspace',async()=>{
   await page.locator('#login-tab').click();
   await page.locator('#email').fill(email);
   await page.locator('#password').fill(password);
   const responsePromise=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/auth/login'&&response.request().method()==='POST',{timeout:30000});
   await page.locator('#submit').click();
   const response=await responsePromise;
   assert(response.status()===200,`login returned HTTP ${response.status()}: ${await responseError(response)}`);
   await waitForWorkspace();
   await screenshot('live-auth-desktop-signed-in.png');
   return {httpStatus:response.status(),workspaceVisible:true};
  });

  await check('desktop','final logout revokes the test session',async()=>{
   await logout();
   await page.locator('#auth-view').waitFor({state:'visible'});
   report.cleanup.push({type:'session',status:'logged-out'});
   return {authVisible:true};
  });

  await check('desktop','logout protects authenticated endpoints',async()=>{
   const protectedPaths=['/api/auth/me','/api/conversations'];
   for(const path of protectedPaths){
    const response=await context.request.get(base+path);
    assert(response.status()===401,`${path} returned HTTP ${response.status()} after logout`);
   }
   return {protectedPaths,httpStatus:401};
  });
 }else{
  report.checks.push({viewport:'desktop',name:'authenticated workspace and AI checks',status:'failed',error:'Registration did not complete; dependent checks were not run.'});
 }
}catch(error){
 report.checks.push({viewport:currentViewport,name:'authenticated audit execution',status:'failed',error:error.stack||error.message});
 try{await screenshot(`live-auth-${currentViewport}-failure.png`);}catch{}
}finally{
 // Best-effort cleanup if an earlier check stopped the UI flow partway through.
 if(page&&registered){
  if(conversationId){
   try{
    const result=await page.evaluate(async id=>{try{await window.aetherApi('/api/conversations/'+encodeURIComponent(id),{method:'DELETE'});return 'deleted';}catch(error){return error.message;}},conversationId);
    if(result!=='deleted')throw new Error(result);
    report.cleanup.push({type:'conversation',status:'deleted'});
    conversationId=null;
   }catch(error){report.cleanup.push({type:'conversation',status:'failed',error:String(error.message).slice(0,240)});}
  }
  try{
   if(await page.locator('#workspace-view').isVisible()){
    await page.locator('#logout').click({timeout:5000});
    await page.locator('#auth-view').waitFor({state:'visible',timeout:5000});
    report.cleanup.push({type:'session',status:'logged-out'});
   }
  }catch(error){report.cleanup.push({type:'session',status:'failed',error:String(error.message).slice(0,240)});}
 }
 await browser.close();
}

report.finishedAt=new Date().toISOString();
report.summary={passed:report.checks.filter(item=>item.status==='passed').length,failed:report.checks.filter(item=>item.status==='failed').length,blocked:report.checks.filter(item=>item.status==='blocked').length,consoleErrors:report.consoleErrors.length,expectedConsoleErrors:report.expectedConsoleErrors.length,pageErrors:report.pageErrors.length,failedRequests:report.failedRequests.length,expectedFailedRequests:report.expectedFailedRequests.length,httpErrors:report.httpErrors.length,expectedHttpErrors:report.expectedHttpErrors.length};
report.aiGenerationVerified=report.checks.some(item=>item.name==='AI chat returns a generated response'&&item.status==='passed');
report.defaultAiGenerationVerified=report.aiGenerationVerified&&!auditModel;
report.auditPassed=isAuditPassed(report,{requireAi:true});
await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
const screenshots=(await readdir(out)).filter(name=>name.endsWith('.png')).sort();
const accountNote=report.accountCreated?'A random temporary test account was created through the registration UI. Credentials and tokens are not included in this report. The app has no account-deletion endpoint; logout and generated-conversation cleanup were attempted.':'No test account was created. Credentials and tokens are not included in this report.';
// The inference object is whitelisted above and contains no model URL or bearer token.
const inferenceNote=report.inference?JSON.stringify(report.inference):'Not captured.';
const lines=['# Live authenticated AETHER AI browser audit','',`URL: ${base}`,`Started: ${report.startedAt}`,`Finished: ${report.finishedAt}`,'',`Health: HTTP ${report.health?.status ?? 'not run'} — ${JSON.stringify(report.health?.body||report.health?.error)}`,`Model override: ${auditModel||'site default'}`,'',`Audit result: ${report.auditPassed?'PASS':'FAIL'}`,`Checks: ${report.summary.passed} passed, ${report.summary.failed} failed, ${report.summary.blocked} blocked`,`Console errors: ${report.summary.consoleErrors}; expected console errors: ${report.summary.expectedConsoleErrors}; page errors: ${report.summary.pageErrors}; failed requests: ${report.summary.failedRequests}; expected failed requests: ${report.summary.expectedFailedRequests}; HTTP errors: ${report.summary.httpErrors}; expected HTTP errors: ${report.summary.expectedHttpErrors}`,'',accountNote,'','## Inference diagnostics','',inferenceNote,'','## Checks',''];
for(const item of report.checks){
 const details=item.status==='blocked'&&item.details?` — ${JSON.stringify(item.details)}`:'';
 lines.push(`- **${item.status.toUpperCase()}** [${item.viewport}] ${item.name}${item.error?' — '+item.error:''}${details}`);
}
const providerNote=report.aiGenerationVerified
 ? auditModel
  ? `AI generation passed with explicit model override ${auditModel}; the site default remains unverified.`
  : report.inference?.modelFallback
   ? `AI generation passed through the disclosed compatibility fallback ${report.inference.modelFallback.from} → ${report.inference.modelFallback.to}; update the Render default when possible.`
   : 'AI generation passed in this run.'
 : report.summary.blocked
 ? 'Blocked checks are not passes. The inference provider or its configuration prevented AI generation, so AI generation remains unverified until the provider is remediated and this check passes.'
 : 'AI generation was not verified; see the failed checks above.';
lines.push('','## Console errors','',...(report.consoleErrors.length?report.consoleErrors.map(item=>`- [${item.viewport}] ${item.text}`):['None captured.']),'','## Page errors','',...(report.pageErrors.length?report.pageErrors.map(item=>`- [${item.viewport}] ${item.text}`):['None captured.']),'','## Failed requests','',...(report.failedRequests.length?report.failedRequests.map(item=>`- [${item.viewport}] ${item.method} ${item.url} — ${item.failure}`):['None captured.']),'','## HTTP errors','',...(report.httpErrors.length?report.httpErrors.map(item=>`- [${item.viewport}] ${item.status} ${item.method} ${item.url}`):['None captured.']),'','## Cleanup','',...(report.cleanup.length?report.cleanup.map(item=>`- ${item.type}: ${item.status}${item.error?' — '+item.error:''}`):['No cleanup attempted.']),'','## Screenshots','',...(screenshots.length?screenshots:['None captured.']),'',providerNote);
await writeFile(join(out,'report.md'),lines.join('\n'));
console.log(JSON.stringify(report.summary,null,2));
console.log('Report: '+join(out,'report.md'));
// A blocked provider or any unexpected audit error is not a passing launch.
if(!report.auditPassed)process.exitCode=1;
