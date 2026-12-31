export function urlPath(value){
 try{return new URL(value).pathname;}catch{return "";}
}

export function isExpectedAuthResponse(response,expected,active){
 if(!active)return false;
 const request=response.request();
 return response.status()===expected.status&&request.method()===expected.method&&urlPath(response.url())===expected.path;
}

export function isExpectedAuthConsoleError(message,expected,active=true){
 if(!active||message.type()!=="error")return false;
 const location=message.location?.()||{};
 if(urlPath(location.url)!==expected.path)return false;
 const text=String(message.text?.()||"");
 return /Failed to load resource/i.test(text)&&new RegExp(`\\b${expected.status}\\b`).test(text);
}

export function isHealthy(health){
 return Number(health?.status)===200&&health?.body?.status==="ok"&&health?.body?.database==="connected";
}

export function isAuditPassed(report,{requireAi=false}={}){
 const summary=report.summary||{};
 const failedCheck=(report.checks||[]).some(item=>item.status==="failed"||item.status==="blocked");
 const failedCleanup=(report.cleanup||[]).some(item=>item.status==="failed");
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
  (!requireAi||report.aiGenerationVerified===true)
 );
}
