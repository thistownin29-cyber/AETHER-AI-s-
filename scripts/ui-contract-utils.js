export function hasLiveDataChatResponse(app){
 return typeof app==="string"&&app.includes("Array.isArray(data.liveData?.sources)")&&app.includes("liveSources.length");
}
