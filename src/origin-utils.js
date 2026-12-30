function normalizeOrigin(value){
 if(typeof value!=="string"||!value.trim())return null;
 try{
  const url=new URL(value);
  if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.pathname!=="/"||url.search||url.hash)return null;
  return url.origin;
 }catch{return null;}
}

export function isTrustedOrigin(suppliedOrigin,configuredOrigin,requestOrigin){
 const supplied=normalizeOrigin(suppliedOrigin);
 if(!supplied)return false;
 return supplied===normalizeOrigin(configuredOrigin)||supplied===normalizeOrigin(requestOrigin);
}
