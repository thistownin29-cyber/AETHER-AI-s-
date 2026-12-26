import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const [html,app,workspace,coding,server,styles,premium,chat,providers]=await Promise.all([
 readFile(join(root,"public/index.html"),"utf8"),
 readFile(join(root,"public/app.js"),"utf8"),
 readFile(join(root,"public/workspace.js"),"utf8"),
 readFile(join(root,"public/coding.js"),"utf8"),
 readFile(join(root,"src/server.js"),"utf8"),
 readFile(join(root,"public/styles.css"),"utf8"),
 readFile(join(root,"public/premium.css"),"utf8"),
 readFile(join(root,"src/chat.js"),"utf8"),
 readFile(join(root,"src/providers.js"),"utf8")
]);
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
const seen=new Set();
const duplicates=new Set();
for(const id of ids){if(seen.has(id))duplicates.add(id);seen.add(id);}
const referenced=[
 ...app.matchAll(/document\.(?:querySelector|getElementById)\(\s*"\#?([A-Za-z][\w:-]*)"\s*\)/g),
 ...workspace.matchAll(/\$\(\s*"\#([A-Za-z][\w:-]*)"\s*\)/g),
 ...coding.matchAll(/q\(\s*\x27\#([A-Za-z][\w:-]*)\x27\s*\)/g)
].map(match=>match[1]);
const missing=[...new Set(referenced.filter(id=>!seen.has(id)))];
const routes=[...server.matchAll(/app\.(?:get|post|put|delete)\("([^"]+)"/g)].map(match=>match[1]);
const apiCalls=[...app.matchAll(/(?:api|fetch)\(\s*"(\/api\/[^"]+)"/g)].map(match=>match[1]);
const unmatchedRoutes=[...new Set(apiCalls.filter(path=>!routes.some(route=>route===path||(route.includes(":")&&path.startsWith(route.slice(0,route.indexOf(":")))))))];
const localAssets=[
 ...html.matchAll(/<script[^>]+src="([^"]+)"/g),
 ...html.matchAll(/<link[^>]+href="([^"]+\.css(?:\?[^"]*)?)"/g)
].map(match=>match[1]).filter(path=>path.startsWith("/"));
const missingAssets=[];
for(const asset of new Set(localAssets)){
 const file=asset.split("?")[0].replace(/^\/+/,"");
 try{await readFile(join(root,"public",file),"utf8");}
 catch{missingAssets.push(asset);}
}
const css=styles+"\n"+premium;
const cssBraceDelta=(css.match(/{/g)||[]).length-(css.match(/}/g)||[]).length;
const requiredCodingIds=["trends-section","trendsHeading","trendsBody","coding-section","code-editor","code-highlight","code-preview","code-ai-send","code-import","code-import-input"];
const missingCodingIds=requiredCodingIds.filter(id=>!seen.has(id));
const deepWorkIds=["work-mode","sidebar-toggle","sidebar-backdrop","sidebar-close"];
const missingDeepWorkIds=deepWorkIds.filter(id=>!seen.has(id));
const deepWorkMarkers=["generateDeepReply","qualityPass","AETHER DEEP WORK MODE","claude-opus-5-6","map(m=>m.content).filter(Boolean).join"]; 
const missingDeepWorkMarkers=deepWorkMarkers.filter(marker=>!(chat+"\n"+providers).includes(marker));\nconst navigationMarkers=["translate3d(-105%,0,0)","translate3d(0,0,0)","grid-template-columns:272px minmax(0,1fr)","backdrop-filter:none!important"];\nconst missingNavigationMarkers=navigationMarkers.filter(marker=>!premium.includes(marker));
const responsiveMarkers=["#trends-section .trends-layout","@media(max-width:767px)","@media(min-width:768px)","overflow-x:hidden"];
const missingResponsiveMarkers=responsiveMarkers.filter(marker=>!css.includes(marker));

if(duplicates.size||missing.length||unmatchedRoutes.length||missingAssets.length||cssBraceDelta!==0||missingCodingIds.length||missingResponsiveMarkers.length||missingDeepWorkIds.length||missingDeepWorkMarkers.length||missingNavigationMarkers.length){
 if(duplicates.size)console.error("Duplicate HTML IDs:",[...duplicates].join(", "));
 if(missing.length)console.error("JavaScript references missing HTML IDs:",missing.join(", "));
 if(unmatchedRoutes.length)console.error("Frontend calls have no matching backend route:",unmatchedRoutes.join(", "));
 if(missingAssets.length)console.error("Missing local script or stylesheet assets:",missingAssets.join(", "));
 if(cssBraceDelta!==0)console.error("CSS brace balance is invalid:",cssBraceDelta);
 if(missingCodingIds.length)console.error("Coding Studio is missing required controls:",missingCodingIds.join(", "));
 if(missingDeepWorkIds.length)console.error("Deep Work UI is missing controls:",missingDeepWorkIds.join(", "));
 if(missingDeepWorkMarkers.length)console.error("Deep Work backend/provider behavior is missing:",missingDeepWorkMarkers.join(", "));\n if(missingNavigationMarkers.length)console.error("Navigation layout fixes are missing:",missingNavigationMarkers.join(", "));
 if(missingResponsiveMarkers.length)console.error("Responsive layout safeguards are missing:",missingResponsiveMarkers.join(", "));
 process.exit(1);
}
console.log("UI contract passed: "+ids.length+" unique IDs; "+referenced.length+" selectors resolve; "+new Set(apiCalls).size+" API paths match; "+new Set(localAssets).size+" local assets exist; responsive, Trends Lab, Coding Studio, and Deep Work checks passed.");
