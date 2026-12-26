export function aetherModelCatalogUrl(baseUrl){
 return String(baseUrl).replace(/\\/+$/,"")+"/models";
}
export function aetherChatCompletionsUrl(baseUrl){
 const base=String(baseUrl).replace(/\\/+$/,"");
 return /\\/chat\\/completions$/i.test(base)?base:base+"/chat/completions";
}
export function extractAetherChatText(data){
 const content=data?.choices?.[0]?.message?.content;
 return Array.isArray(content)?content.map(part=>part?.text||"").filter(Boolean).join("\\n"):content;
}
