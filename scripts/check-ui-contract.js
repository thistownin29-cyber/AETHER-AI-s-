import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const [html,app]=await Promise.all([
 readFile(join(root,"public/index.html"),"utf8"),
 readFile(join(root,"public/app.js"),"utf8")
]);
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
const seen=new Set();
const duplicates=new Set();
for(const id of ids){if(seen.has(id))duplicates.add(id);seen.add(id);}
const referenced=[...app.matchAll(/document\.(?:querySelector|getElementById)\(\s*["'`]#?([A-Za-z][\w:-]*)["'`]\s*\)/g)].map(match=>match[1]);
const missing=[...new Set(referenced.filter(id=>!seen.has(id)))];
if(duplicates.size||missing.length){
 if(duplicates.size)console.error("Duplicate HTML IDs:",[...duplicates].join(", "));
 if(missing.length)console.error("JavaScript references missing HTML IDs:",missing.join(", "));
 process.exit(1);
}
console.log("UI contract check passed: "+ids.length+" unique HTML IDs; "+referenced.length+" static JavaScript selectors resolve.");
