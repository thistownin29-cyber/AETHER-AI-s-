import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {isAuditPassed,isExpectedAuthConsoleError,isHealthy,urlPath} from './audit-utils.mjs';

const base=process.env.LIVE_BASE_URL||'https://aether-ai-s.onrender.com';
const out=process.env.LIVE_AUDIT_OUT||join(process.cwd(),'test-results','live-audit');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});
const report={base,startedAt:new Date().toISOString(),health:null,viewports:[],checks:[],consoleErrors:[],expectedConsoleErrors:[],pageErrors:[],failedRequests:[],expectedFailedRequests:[],httpErrors:[],expectedHttpErrors:[]};
const viewports={desktop:{width:1440,height:1000},tablet:{width:834,height:1112},mobile:{width:390,height:844}};

function check(viewport,name,fn){
 return Promise.resolve().then(fn).then(details=>report.checks.push({viewport,name,status:'passed',details})).catch(error=>report.checks.push({viewport,name,status:'failed',error:error.message}));
}
function assert(value,message){if(!value)throw new Error(message);}
async function layout(page){
 return page.evaluate(()=>({
  title:document.title,
  innerWidth,
  scrollWidth:document.documentElement.scrollWidth,
  overflow:document.documentElement.scrollWidth>innerWidth+1,
  overflowingElements:document.documentElement.scrollWidth>innerWidth+1?[...document.querySelectorAll('body *')].map(el=>{const r=el.getBoundingClientRect();return {tag:el.tagName,id:el.id,className:String(el.className||''),left:Math.round(r.left),right:Math.round(r.right),width:Math.round(r.width)};}).filter(el=>el.right>innerWidth+1||el.left < -1).slice(0,20):[],
  authVisible:!!document.querySelector('#auth-view')&&!document.querySelector('#auth-view').classList.contains('hidden'),
  workspaceHidden:!!document.querySelector('#workspace-view')&&document.querySelector('#workspace-view').classList.contains('hidden'),
  brokenImages:[...document.images].filter(image=>image.complete&&image.naturalWidth===0).map(image=>image.currentSrc||image.src),
  visibleControls:[...document.querySelectorAll('button,a.button')].filter(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';}).length,
  disabledVisibleControls:[...document.querySelectorAll('button:disabled,a[aria-disabled="true"]')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0;}).length
 }));
}
async function screenshot(page,name){await page.screenshot({path:join(out,name),fullPage:true});}

try{
 const healthContext=await browser.newContext();
 try{
  const health=await healthContext.request.get(base+'/health',{timeout:60000});
  const healthBody=await health.json().catch(()=>null);
  report.health={status:health.status(),body:healthBody};
 }catch(error){report.health={status:'error',error:error.message};}
 finally{await healthContext.close();}
 await check('desktop','health endpoint reports a connected database',async()=>{
  assert(isHealthy(report.health),`health returned ${JSON.stringify(report.health)}`);
  return report.health;
 });

 for(const [name,viewport] of Object.entries(viewports)){
  const context=await browser.newContext({viewport,reducedMotion:'reduce'});
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  const view={name,viewport};report.viewports.push(view);
  let initialRefreshResponseSeen=false,expectedInvalidLogin=false;
  page.on('framenavigated',frame=>{if(frame===page.mainFrame())initialRefreshResponseSeen=false;});
  page.on('console',message=>{
   if(message.type()!=='error')return;
   const item={viewport:name,text:message.text(),location:message.location()};
   const expectedRefresh=isExpectedAuthConsoleError(message,{path:'/api/auth/refresh',status:401});
   const expectedLogin=isExpectedAuthConsoleError(message,{path:'/api/auth/login',status:401});
   if(expectedRefresh||expectedLogin)report.expectedConsoleErrors.push(item);
   else report.consoleErrors.push(item);
  });
  page.on('pageerror',error=>report.pageErrors.push({viewport:name,text:error.message}));
  page.on('requestfailed',request=>{
   const item={viewport:name,method:request.method(),url:request.url(),failure:request.failure()?.errorText||'unknown'};
   if(item.failure==='net::ERR_ABORTED')report.expectedFailedRequests.push(item);
   else report.failedRequests.push(item);
  });
  page.on('response',response=>{
   const path=urlPath(response.url()),method=response.request().method();
   let expected=false;
   if(path==='/api/auth/refresh'&&method==='POST'){
    expected=!initialRefreshResponseSeen&&response.status()===401;
    initialRefreshResponseSeen=true;
   }
   if(path==='/api/auth/login'&&method==='POST'&&expectedInvalidLogin){
    expected=response.status()===401;
    expectedInvalidLogin=false;
   }
   if(response.status()<400)return;
   const item={viewport:name,method,url:response.url(),status:response.status()};
   if(expected)report.expectedHttpErrors.push(item);
   else report.httpErrors.push(item);
  });
  try{
   const response=await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:60000});
   await page.locator('#auth-view').waitFor({state:'visible',timeout:30000});
   await page.waitForTimeout(1200);
   const initial=await layout(page);view.initial=initial;
   await check(name,'home loads and signed-out shell is visible',async()=>{
    assert(response?.status()===200,'home HTTP status was '+response?.status());
    assert(initial.title==='AETHER AI','unexpected title: '+initial.title);
    assert(initial.authVisible&&initial.workspaceHidden,'signed-out/workspace visibility is incorrect');
    return {httpStatus:response?.status(),title:initial.title};
   });
   await check(name,'responsive layout has no horizontal overflow',async()=>{
    assert(!initial.overflow,'scrollWidth '+initial.scrollWidth+' exceeds viewport '+initial.innerWidth);
    return {innerWidth:initial.innerWidth,scrollWidth:initial.scrollWidth};
   });
   await check(name,'no broken images or disabled visible controls',async()=>{
    assert(initial.brokenImages.length===0,'broken images: '+initial.brokenImages.join(', '));
    assert(initial.disabledVisibleControls===0,'disabled visible controls: '+initial.disabledVisibleControls);
    return {brokenImages:initial.brokenImages,visibleControls:initial.visibleControls};
   });
   await screenshot(page,`live-${name}-signed-out.png`);

   await check(name,'showcase navigation loads and returns',async()=>{
    try{
     await page.locator('a.showcase-link').first().click();
     await page.waitForURL('**/showcase.html',{timeout:30000});
     await page.locator('#showcase-title').waitFor({state:'visible'});
     const showcase=await layout(page);
     await screenshot(page,`live-${name}-showcase.png`);
     assert(!showcase.overflow,'showcase horizontal overflow: '+JSON.stringify(showcase.overflowingElements));
     assert(showcase.brokenImages.length===0,'showcase broken images: '+showcase.brokenImages.join(', '));
     return {showcaseTitle:showcase.title,overflow:showcase.overflow,overflowingElements:showcase.overflowingElements};
    }finally{
     if(new URL(page.url()).pathname==='/showcase.html'){
      await page.goBack({waitUntil:'domcontentloaded'});
      await page.locator('#auth-view').waitFor({state:'visible'});
     }
    }
   });

   await check(name,'authentication tabs switch correctly',async()=>{
    await page.locator('#register-tab').click();
    await page.locator('#auth-title').filter({hasText:'Create your account.'}).waitFor();
    await page.locator('#login-tab').click();
    await page.locator('#auth-title').filter({hasText:'Welcome back.'}).waitFor();
    return {register:'Create your account.',login:'Welcome back.'};
   });

   if(name==='desktop'){
    await check(name,'invalid login returns an actionable error without opening workspace',async()=>{
     await page.locator('#email').fill('live-audit-invalid@example.com');
     await page.locator('#password').fill('not-a-real-password-123');
     const responsePromise=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/auth/login'&&response.request().method()==='POST',{timeout:30000});
     expectedInvalidLogin=true;
     await page.locator('#submit').click();
     const loginResponse=await responsePromise;
     assert(loginResponse.status()===401,`invalid login returned HTTP ${loginResponse.status()}`);
     await page.locator('#auth-message').filter({hasText:/./}).waitFor();
     const message=await page.locator('#auth-message').textContent();
     assert((await layout(page)).workspaceHidden,'workspace opened after invalid login');
     await screenshot(page,'live-desktop-auth-error.png');
     return {httpStatus:loginResponse.status(),message};
    });
   }
  }catch(error){
   report.checks.push({viewport:name,name:'audit execution',status:'failed',error:error.stack||error.message});
   try{await screenshot(page,`live-${name}-failure.png`);}catch{}
  }finally{await context.close();}
 }
}finally{await browser.close();}
report.finishedAt=new Date().toISOString();
report.summary={passed:report.checks.filter(item=>item.status==='passed').length,failed:report.checks.filter(item=>item.status==='failed').length,consoleErrors:report.consoleErrors.length,expectedConsoleErrors:report.expectedConsoleErrors.length,pageErrors:report.pageErrors.length,failedRequests:report.failedRequests.length,expectedFailedRequests:report.expectedFailedRequests.length,httpErrors:report.httpErrors.length,expectedHttpErrors:report.expectedHttpErrors.length};
report.auditPassed=isAuditPassed(report);
await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
const lines=['# Live AETHER AI browser audit','',`URL: ${base}`,`Started: ${report.startedAt}`,`Finished: ${report.finishedAt}`,'',`Health: HTTP ${report.health?.status ?? 'not run'} — ${JSON.stringify(report.health?.body||report.health?.error)}`,'',`Audit result: ${report.auditPassed?'PASS':'FAIL'}`,`Checks: ${report.summary.passed} passed, ${report.summary.failed} failed`,`Console errors: ${report.summary.consoleErrors}; expected console errors: ${report.summary.expectedConsoleErrors}; page errors: ${report.summary.pageErrors}; failed requests: ${report.summary.failedRequests}; expected failed requests: ${report.summary.expectedFailedRequests}; HTTP errors: ${report.summary.httpErrors}; expected HTTP errors: ${report.summary.expectedHttpErrors}`,'','## Checks',''];
for(const item of report.checks)lines.push(`- **${item.status.toUpperCase()}** [${item.viewport}] ${item.name}${item.error?' — '+item.error:''}`);
lines.push('','## Console errors','',...(report.consoleErrors.length?report.consoleErrors.map(item=>`- [${item.viewport}] ${item.text}`):['None captured.']),'','## Page errors','',...(report.pageErrors.length?report.pageErrors.map(item=>`- [${item.viewport}] ${item.text}`):['None captured.']),'','## Failed requests','',...(report.failedRequests.length?report.failedRequests.map(item=>`- [${item.viewport}] ${item.method} ${item.url} — ${item.failure}`):['None captured.']),'','## HTTP errors','',...(report.httpErrors.length?report.httpErrors.map(item=>`- [${item.viewport}] ${item.status} ${item.method} ${item.url}`):['None captured.']),'','## Screenshots','',...Object.keys(viewports).flatMap(name=>[`live-${name}-signed-out.png`,`live-${name}-showcase.png`]),'live-desktop-auth-error.png','','Successful authenticated sign-in and successful AI generation were not tested by this signed-out audit.');
await writeFile(join(out,'report.md'),lines.join('\n'));
console.log(JSON.stringify(report.summary,null,2));
console.log('Report: '+join(out,'report.md'));
if(!report.auditPassed)process.exitCode=1;
