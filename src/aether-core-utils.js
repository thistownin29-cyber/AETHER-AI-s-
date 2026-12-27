function trimTrailingSlashes(value){
 let result=String(value??"").trim();
 while(result.endsWith("/"))result=result.slice(0,-1);
 return result;
}
export function aetherModelCatalogUrl(baseUrl){
 const base=trimTrailingSlashes(baseUrl);
 return /\/models$/i.test(base)?base:base+"/models";
}
export function aetherChatCompletionsUrl(baseUrl){
 const base=trimTrailingSlashes(baseUrl);
 return /\/chat\/completions$/i.test(base)?base:base+"/chat/completions";
}
function textFromContent(content){
 if(typeof content==="string")return content;
 if(!Array.isArray(content))return "";
 return content.map(part=>{
  if(typeof part==="string")return part;
  if(part&&typeof part.text==="string")return part.text;
  if(part&&typeof part.content==="string")return part.content;
  return "";
 }).filter(Boolean).join("\n");
}
export function extractAetherChatText(data){
 const message=data?.choices?.[0]?.message;
 if(message)return textFromContent(message.content);
 const output=Array.isArray(data?.output)?data.output:[];
 return output.flatMap(item=>item?.type==="message"?(item.content||[]).filter(part=>part?.type==="output_text").map(part=>part.text||[]):[]).flat().join("\n");
}
