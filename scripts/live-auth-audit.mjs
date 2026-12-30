import {chromium} from '@playwright/test';
import {randomBytes} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const base=process.env.LIVE_BASE_URL||'https://aether-ai-s.onrender.com';
const out=process.env.LIVE_AUTH_AUDIT_OUT||join(process.cwd(),'test-results','live-auth-audit');
const viewports={desktop:{width:1440,height:1000},tablet:{width:834,height:1112},mobile:{width:390,height:844}};
await mkdir(out,{recursive:true});

const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});
const report={base,startedAt:new Date().toISOString(),accountCreated:false,health:null,checks:[],consoleErrors:[],pageErrors:[],failedRequests:[],httpErrors:[],cleanup:[]};
let context,page,currentViewport='desktop',email,password,registered=false,conversationId=null;

function assert(value,message){if(!value)throw new Error(message);}
async function screenshot(name){if(!page)return;await page.screenshot({path:join(out,name),fullPage:true});}
async function check(name,fn){
 try{
  const details=await fn();
  report.checks.push({viewport:currentViewport,name,status:'passed',details});
 }catch(error){
  report.checks.push({viewport:currentViewport,name,status:'failed',error:error.message});
  try{await screenshot(`live-auth-${currentViewport}-failure.png`);}catch{}
 }
}
async function responseError(response){
 const data=await response.json().catch(()=>null);
 return data?.error||`HTTP ${response.status()}`;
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
 page.on('console',message=>{if(message.type()==='error')report.consoleErrors.push({viewport:currentViewport,text:message.text(),location:message.location()});});
 page.on('pageerror',error=>report.pageErrors.push({viewport:currentViewport,text:error.message}));
 page.on('requestfailed',request=>report.failedRequests.push({viewport:currentViewport,method:request.method(),url:request.url(),failure:request.failure()?.errorText||'unknown'}));
 page.on('response',response=>{if(response.status()>=400)report.httpErrors.push({viewport:currentViewport,method:response.request().method(),url:response.url(),status:response.status()});});

 const health=await context.request.get(base+'/health',{timeout:60000});
 const healthBody=await health.json().catch(()=>null);
 report.health={status:health.status(),body:healthBody};

 // Credentials are generated in this process and are never written to the report or logs.
 email=`live-auth-${Date.now()}-${randomBytes(6).toString('hex')}@example.com`;
 password=`Aether!${randomBytes(24).toString('base64url')}`;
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
  await check('desktop','AI chat returns a generated response',async()=>{
   await page.locator('#chat-input').fill('Reply with a short confirmation that the live audit chat is working.');
   const responsePromise=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/chat'&&response.request().method()==='POST',{timeout:120000});
   await page.locator('#send-chat').click();
   const response=await responsePromise;
   const data=await response.json().catch(()=>null);
   conversationId=typeof data?.conversationId==='string'?data.conversationId:null;
   assert(response.ok(),`AI request returned HTTP ${response.status()}: ${data?.error||'unreadable response'}`);
   assert(typeof data?.reply==='string'&&data.reply.trim(),'AI response did not contain a non-empty reply');
   await page.locator('#chat-messages .chat-message.assistant').last().waitFor({state:'visible',timeout:30000});
   await screenshot('live-auth-desktop-ai-chat.png');
   return {httpStatus:response.status(),conversationCreated:Boolean(conversationId),replyLength:data.reply.length};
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
 }else{
  report.checks.push({viewport:'desktop',name:'authenticated workspace and AI checks',status:'failed',error:'Registration did not complete; dependent checks were not run.'});
 }
}catch(error){
 report.checks.push({viewport:currentViewport,name:'authenticated audit execution',status:'failed',error:error.stack||error.message});
 try{await screenshot(`live-auth-${currentViewport}-failure.png`);}catch{}
}finally{
 // Best-effort cleanup if an earlier check stopped the UI flow partway through.
 if(page&&registered){
  try{
   if(conversationId)await page.evaluate(async id=>{try{await window.aetherApi('/api/conversations/'+encodeURIComponent(id),{method:'DELETE'});}catch{}},conversationId);
   if(await page.locator('#workspace-view').isVisible())await page.locator('#logout').click({timeout:5000});
  }catch{}
 }
 await browser.close();
}

report.finishedAt=new Date().toISOString();
report.summary={passed:report.checks.filter(item=>item.status==='passed').length,failed:report.checks.filter(item=>item.status==='failed').length,consoleErrors:report.consoleErrors.length,pageErrors:report.pageErrors.length,failedRequests:report.failedRequests.length,httpErrors:report.httpErrors.length};
await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
const lines=['# Live authenticated AETHER AI browser audit','',`URL: ${base}`,`Started: ${report.startedAt}`,`Finished: ${report.finishedAt}`,'',`Health: HTTP ${report.health?.status ?? 'not run'} — ${JSON.stringify(report.health?.body||report.health?.error)}`,'',`Checks: ${report.summary.passed} passed, ${report.summary.failed} failed`,`Console errors: ${report.summary.consoleErrors}; page errors: ${report.summary.pageErrors}; failed requests: ${report.summary.failedRequests}; HTTP errors: ${report.summary.httpErrors}`,'','A random temporary test account was created through the registration UI. Credentials and tokens are not included in this report. The app has no account-deletion endpoint; logout and generated-conversation cleanup were attempted.','','## Checks',''];
for(const item of report.checks)lines.push(`- **${item.status.toUpperCase()}** [${item.viewport}] ${item.name}${item.error?' — '+item.error:''}`);
lines.push('','## Console errors','',...(report.consoleErrors.length?report.consoleErrors.map(item=>`- [${item.viewport}] ${item.text}`):['None captured.']),'','## Page errors','',...(report.pageErrors.length?report.pageErrors.map(item=>`- [${item.viewport}] ${item.text}`):['None captured.']),'','## Failed requests','',...(report.failedRequests.length?report.failedRequests.map(item=>`- [${item.viewport}] ${item.method} ${item.url} — ${item.failure}`):['None captured.']),'','## HTTP errors','',...(report.httpErrors.length?report.httpErrors.map(item=>`- [${item.viewport}] ${item.status} ${item.method} ${item.url}`):['None captured.']),'','## Screenshots','',...['live-auth-desktop-workspace.png','live-auth-desktop-dashboard.png','live-auth-tablet-dashboard.png','live-auth-mobile-dashboard.png','live-auth-desktop-chat.png','live-auth-tablet-chat.png','live-auth-mobile-chat.png','live-auth-desktop-ai-chat.png','live-auth-desktop-logged-out.png','live-auth-desktop-signed-in.png'],'','Successful AI generation depends on a configured inference provider. A provider configuration error is reported as a failed check, not treated as a passing generation test.');
await writeFile(join(out,'report.md'),lines.join('\n'));
console.log(JSON.stringify(report.summary,null,2));
console.log('Report: '+join(out,'report.md'));
if(report.summary.failed||report.summary.pageErrors)process.exitCode=1;
