export function safeHealthError(error,databaseUrl){
 const code=typeof error?.code==="string"?error.code:(typeof error?.name==="string"?error.name:"UNKNOWN");
 let message=typeof error?.message==="string"?error.message:String(error??"Unknown database error");
 const secrets=[databaseUrl];
 try{
  const url=new URL(databaseUrl);
  secrets.push(url.username,url.password);
  if(url.username)secrets.push(decodeURIComponent(url.username));
  if(url.password)secrets.push(decodeURIComponent(url.password));
 }catch{}
 for(const secret of secrets){
  if(secret&&secret.length>=3)message=message.split(secret).join("[redacted]");
 }
 return {code,message:message.slice(0,500)};
}
