export function urlPath(value){
 try{return new URL(value).pathname;}catch{return "";}
}

export function isExpectedAuthResponse(response,expected,active){
 if(!active)return false;
 const request=response.request();
 return response.status()===expected.status&&request.method()===expected.method&&urlPath(response.url())===expected.path;
}

export function isExpectedAuthConsoleError(message,expected,active=false){
 if(!active||message.type()!=="error")return false;
 const location=message.location?.()||{};
 if(urlPath(location.url)!==expected.path)return false;
 const text=String(message.text?.()||"");
 return /Failed to load resource/i.test(text)&&new RegExp(`\\b${expected.status}\\b`).test(text);
}

// Chromium emits a failed-resource console message after the response. Keep the
// latest auth response for each navigation so only that exact response can make
// its console message expected; a later refresh can never inherit the exemption.
export function createAuthErrorClassifier(){
 let sequence=0,navigation=0;
 const responses=[];
 return {
  navigated(){navigation+=1;responses.length=0;},
  response(response,expected=false){
   const path=urlPath(response.url());
   if(!["/api/auth/refresh","/api/auth/login"].includes(path)||response.request().method()!=="POST")return;
   responses.push({sequence:++sequence,navigation,path,status:response.status(),expected:expected===true,consoleSeen:false});
  },
  console(message){
   if(message.type()!=="error")return false;
   const path=urlPath(message.location?.().url);
   if(!["/api/auth/refresh","/api/auth/login"].includes(path))return false;
   const current=++sequence;
   let prior=null;
   for(let index=responses.length-1;index>=0;index--){
    const item=responses[index];
    if(item.navigation===navigation&&item.path===path&&item.sequence<current){prior=item;break;}
   }
   if(!prior||prior.consoleSeen)return false;
   const matches=isExpectedAuthConsoleError(message,{path,status:prior.status},prior.expected);
   if(matches)prior.consoleSeen=true;
   return matches;
  }
 };
}

export function isHealthy(health){
 return Number(health?.status)===200&&health?.body?.status==="ok"&&health?.body?.database==="connected";
}

export function isAuditPassed(report,{requireAi=false}={}){
 const summary=report.summary||{};
 const failedCheck=(report.checks||[]).some(item=>item.status==="failed"||item.status==="blocked");
 const failedCleanup=(report.cleanup||[]).some(item=>item.status==="failed");
 const deletedConversation=(report.cleanup||[]).some(item=>item.type==="conversation"&&item.status==="deleted");
 const loggedOut=(report.cleanup||[]).some(item=>item.type==="session"&&item.status==="logged-out");
 return Boolean(
  isHealthy(report.health)&&
  !report.fatal&&
  !failedCheck&&
  !failedCleanup&&
  !summary.failed&&
  !summary.blocked&&
  !summary.consoleErrors&&
  !summary.pageErrors&&
  !summary.failedRequests&&
  !summary.httpErrors&&
  (!requireAi||(report.aiGenerationVerified===true&&deletedConversation&&loggedOut))
 );
}
