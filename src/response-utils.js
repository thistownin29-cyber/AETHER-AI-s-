export async function readTextLimited(response,maxBytes,message){
 const declared=Number(response.headers.get("content-length")||0);
 if(Number.isFinite(declared)&&declared>maxBytes)throw new Error(message);
 let text="";
 if(response.body?.getReader){
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let total=0;
  try{
   while(true){
    const {done,value}=await reader.read();
    if(done)break;
    total+=value.byteLength;
    if(total>maxBytes){
     await reader.cancel().catch(()=>{});
     throw new Error(message);
    }
    text+=decoder.decode(value,{stream:true});
   }
   text+=decoder.decode();
  }finally{reader.releaseLock();}
 }else{
  text=await response.text();
  if(new TextEncoder().encode(text).byteLength>maxBytes)throw new Error(message);
 }
 return text;
}
