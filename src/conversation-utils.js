export function normalizeConversationTitle(value){
 if(typeof value!=="string"||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value))return null;
 const title=value.trim();
 const length=[...title].length;
 if(length<1||length>80)return null;
 return title;
}
