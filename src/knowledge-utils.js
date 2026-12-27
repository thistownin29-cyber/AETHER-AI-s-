export function buildVaultContext(notes=[],maxChars=14000){
 const references=[],parts=[];
 let remaining=Math.max(0,Math.min(50000,Number(maxChars)||0));
 for(const note of Array.isArray(notes)?notes:[]){
  if(remaining<=0)break;
  const body=String(note?.content||"");
  if(!body.trim())continue;
  const index=references.length+1;
  const title=String(note.title||"Untitled note");
  const updatedAt=note.updated_at||note.updatedAt||null;
  const date=updatedAt?new Date(updatedAt):null;
  const dateLabel=date&&!Number.isNaN(date.getTime())?date.toISOString():"date unavailable";
  const prefix=(parts.length?"\n\n":"")+"[V"+index+"] "+title+" (updated "+dateLabel+")\n";
  if(prefix.length>=remaining)break;
  const excerpt=body.slice(0,remaining-prefix.length);
  if(!excerpt.trim())break;
  references.push({id:note.id,title,updatedAt});
  parts.push(prefix+excerpt);
  remaining-=prefix.length+excerpt.length;
 }
 return {context:parts.join(""),references};
}

export function validateVaultCitations(text="",sourceCount=0){
 const invalid=[];
 const safeText=String(text).replace(/\[V(\d+)\]/g,(match,rawIndex)=>{
  const index=Number(rawIndex);
  if(Number.isInteger(index)&&index>=1&&index<=sourceCount)return match;
  invalid.push(match);
  return "[unverified vault citation]";
 });
 return {text:safeText,invalid};
}

export function extractVaultCitationIndices(text=""){
 const indices=[];
 for(const match of String(text).matchAll(/\[V(\d+)\]/g)){
  const index=Number(match[1]);
  if(Number.isSafeInteger(index)&&index>0&&!indices.includes(index))indices.push(index);
 }
 return indices;
}
