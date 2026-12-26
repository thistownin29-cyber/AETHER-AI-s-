import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const [html,app,workspace,coding,server]=await Promise.all([
 readFile(join(root,"public/index.html"),"utf8"),
 readFile(join(root,"public/app.js"),"utf8"),
 readFile(join(root,"public/workspace.js"),"utf8"),
 readFile(join(root,"public/coding.js"),"utf8"),
 readFile(join(root,"src/server.js"),"utf8")
]);
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
const seen=new Set();
const duplicates=new Set();
for(const id of ids){if(seen.has(id))duplicates.add(id);seen.add(id);}
const referenced=[...app.matchAll(/document\.(?:querySelector|getElementById)\(\s*"\#?([A-Za-z][\w:-]*)"\s*\)/g),...workspace.matchAll(/\$\(\s*"\#([A-Za-z][\w:-]*)"\s*\)/g),...coding.matchAll(/q\(\s*\x27\#([A-Za-z][\w:-]*)\x27\s*\)/g)].map(match=>match[1]);
const missing=[...new Set(referenced.filter(id=>!seen.has(id)))];
const routes=[...server.matchAll(/app\.(?:get|post|put|delete)\("([^"]+)"/g)].map(match=>match[1]);
const apiCalls=[...app.matchAll(/(?:api|fetch)\(\s*"(\/api\/[^"]+)"/g)].map(match=>match[1]);
const unmatchedRoutes=[...new Set(apiCalls.filter(path=>!routes.some(route=>route===path||(route.includes(":")&&path.startsWith(route.slice(0,route.indexOf(":")))))))];
if(duplicates.size||missing.length||unmatchedRoutes.length){
 if(duplicates.size)console.error("Duplicate HTML IDs:",[...duplicates].join(", "));
 if(missing.length)console.error("JavaScript references missing HTML IDs:",missing.join(", "));
 if(unmatchedRoutes.length)console.error("Frontend calls have no matching backend route:",unmatchedRoutes.join(", "));
 process.exit(1);
}
console.log("UI contract check passed: "+ids.length+" unique HTML IDs; "+referenced.length+" selectors resolve; "+new Set(apiCalls).size+" API paths match backend routes.");
