export function safeHealthError(error,databaseUrl){
 const code=typeof error?.code==="string"?error.code:(typeof error?.name==="string"?error.name:"UNKNOWN");
 let message=typeof error?.message==="string"?error.message:String(error??"Unknown database error");
 const secrets=[databaseUrl];
 try{
  const url=new URL(databaseUrl);
  for(const value of [url.username,url.password]){
   if(!value)continue;
   secrets.push(value);
   try{secrets.push(decodeURIComponent(value));}catch{}
  }
 }catch{}
 for(const secret of secrets){
  if(secret)message=message.split(secret).join("[redacted]");
 }
 return {code,message:message.slice(0,500)};
}
