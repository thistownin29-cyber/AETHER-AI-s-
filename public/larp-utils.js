const PERSONAS=new Set(["creator","founder","artist","gamer"]);
const FORMATS=new Set(["short video","carousel","fictional dashboard","text roleplay"]);
const SESSION_LIMITS={id:100,name:100,character:120,goal:500,boundaries:500,safeWord:80,notes:1000,createdAt:40,updatedAt:40};
const SESSION_KEYS=Object.keys(SESSION_LIMITS);

export function isUnsafeLarpScenario(value){
 return /impersonat|without permission|real person|guaranteed (wealth|income)|scam/i.test(String(value||""));
}

export function buildLarpPrompt({persona="creator",format="short video",scenario=""}={}){
 const cleanPersona=PERSONAS.has(persona)?persona:"creator";
 const cleanFormat=FORMATS.has(format)?format:"short video";
 const cleanScenario=String(scenario||"").trim().slice(0,120)||"a fictional creative journey";
 if(isUnsafeLarpScenario(cleanScenario))return {error:"Choose a fictional, consensual scenario instead."};
 return {prompt:`Create a short, fictional ${cleanFormat} featuring a ${cleanPersona} persona in ${cleanScenario}. Use original visuals and label the result "AI-generated / parody." Use only consensual likenesses, and do not present staged wealth, identity, or financial results as real.`};
}

export function normalizeLarpSession(input={}){
 const text=key=>typeof input?.[key]==="string"?input[key].trim():"";
 return Object.fromEntries(SESSION_KEYS.map(key=>[key,text(key)]));
}

export function validateLarpSession(input={}){
 for(const key of SESSION_KEYS){
  if(input?.[key]!==undefined&&typeof input[key]!=="string")return {error:"Session fields must be text."};
 }
 const session=normalizeLarpSession(input);
 const required=["id","name","character","goal","boundaries","safeWord","createdAt","updatedAt"];
 if(required.some(key=>!session[key]))return {error:"Complete the session name, character, goal, boundaries, safe word, and timestamps before saving."};
 for(const key of SESSION_KEYS){
  if(session[key].length>SESSION_LIMITS[key])return {error:`${key} is too long. Shorten it before saving.`};
 }
 if([session.createdAt,session.updatedAt].some(value=>Number.isNaN(Date.parse(value))))return {error:"Session timestamps must be valid dates."};
 return {value:session};
}
