function trimTrailingSlashes(value){
 let result=String(value);
 while(result.endsWith("/"))result=result.slice(0,-1);
 return result;
}
export function aetherModelCatalogUrl(baseUrl){
 return trimTrailingSlashes(baseUrl)+"/models";
}
export function aetherChatCompletionsUrl(baseUrl){
 const base=trimTrailingSlashes(baseUrl);
 return base.toLowerCase().endsWith("/chat/completions")?base:base+"/chat/completions";
}
export function extractAetherChatText(data){
 const content=data?.choices?.[0]?.message?.content;
 return Array.isArray(content)?content.map(part=>part?.text||"").filter(Boolean).join("\n"):content;
}
