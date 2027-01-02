import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import {rateLimit} from "express-rate-limit";
import {z} from "zod";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";
import {randomBytes} from "node:crypto";
import {readFile} from "node:fs/promises";
import {config} from "./config.js";
import {isTrustedOrigin} from "./origin-utils.js";
import {safeHealthError} from "./health-utils.js";
import {pool} from "./db.js";
import {register,login,refresh,logout,authenticate,me,updateProfile,claimCeo} from "./auth.js";
import {recoveryStatus,requestPasswordReset,confirmPasswordReset,requestEmailVerification,confirmEmailVerification} from "./recovery.js";
import {getUsage,updateUsageBudget} from "./usage.js";
import {listSecurityEvents} from "./security-events.js";
import {listProviders,listModels,saveProvider,removeProvider} from "./providers.js";
import {aetherCoreStatus,probeAetherCore,testAetherCore} from "./aether-core.js";
import {searchResearch,researchProviderStatus} from "./research.js";
import {getSecCompanyOverview,getSecCompanyFundamentals,secProviderStatus} from "./sec.js";
import {getMarketQuote,getMarketCandles,marketDataStatus} from "./market-data.js";
import {listSports,getSportsOdds,getSportsScores,sportsDataStatus} from "./sports-data.js";
import {chat,listConversations,getConversation,renameConversation,deleteConversation} from "./chat.js";
import {getPreferences,updatePreferences,listConsents,setConsent,revokeConsent,startPhoneVerification,confirmPhoneVerification,previewCall,listDeliveries,runScheduledBriefings} from "./jarvis.js";
import {listKnowledge,createKnowledge,updateKnowledge,deleteKnowledge,getKnowledgePreferences,updateKnowledgePreferences} from "./knowledge.js";
import {getCanvaStatus,startCanvaAuthorization,canvaCallback,listCanvaDesigns,getCanvaDesignPages,updateCanvaContext,disconnectCanva} from "./canva.js";
import {getLabsState,updateLabsState,updateLabsCollection,updateLabsPreferences} from "./labs.js";
import {probeAdnyeusLocalBridge,externalAiIntegrationStatus} from "./external-ai.js";
import {probeAdnyeusSite} from "./adnyeus.js";

const app=express();
const here=dirname(fileURLToPath(import.meta.url));
app.disable("x-powered-by");
app.set("trust proxy",config.TRUST_PROXY_HOPS);
app.use((_req,res,next)=>{res.locals.cspNonce=randomBytes(32).toString("hex");next();});
app.use(helmet({contentSecurityPolicy:{directives:{scriptSrc:["'self'",(_req,res)=>`'nonce-${res.locals.cspNonce}'`]}}}));
app.use(cors({origin:config.APP_ORIGIN,credentials:true,methods:["GET","POST","PUT","DELETE"],allowedHeaders:["Content-Type","Authorization","Idempotency-Key"]}));
app.use(express.json({limit:"20kb"}));
app.use(cookieParser());
const authLimit=rateLimit({windowMs:900000,limit:10,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many authentication attempts. Try later."}});
const refreshLimit=rateLimit({windowMs:60000,limit:30,standardHeaders:"draft-8",legacyHeaders:false});
const chatLimit=rateLimit({windowMs:60000,limit:20,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many chat requests. Slow down for a moment."}});
const accountChatLimit=rateLimit({windowMs:60000,limit:60,keyGenerator:req=>req.user.id,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many chat requests for this account. Slow down for a moment."}});
const recoveryLimit=rateLimit({windowMs:900000,limit:5,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many recovery requests. Try again later."}});
const recoveryConfirmLimit=rateLimit({windowMs:900000,limit:10,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many recovery attempts. Try again later."}});
const providerLimit=rateLimit({windowMs:60000,limit:5,standardHeaders:"draft-8",legacyHeaders:false});
const adnyeusChatLimit=rateLimit({windowMs:60000,limit:12,keyGenerator:req=>req.user?.id||req.ip,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Adnyeus allows 12 requests per minute per account. Wait and retry."}});
const adnyeusProviderLimit=(req,res,next)=>req.body?.provider==="adnyeus"?adnyeusChatLimit(req,res,next):next();
const canvaLimit=rateLimit({windowMs:60000,limit:10,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many Canva requests. Wait a moment and try again."}});
const phoneVerificationLimit=rateLimit({windowMs:900000,limit:3,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many phone verification attempts. Try again later."}});
const phoneCallLimit=rateLimit({windowMs:60000,limit:2,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many call requests. Try again later."}});
const researchLimit=rateLimit({windowMs:60000,limit:10,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Research search limit reached. Try again shortly."}});
const financeDataLimit=rateLimit({windowMs:60000,limit:6,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Financial data lookup limit reached. Try again shortly."}});
const sportsDataLimit=rateLimit({windowMs:60000,limit:6,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Sports data lookup limit reached. Try again shortly."}});
const knowledgeWriteLimit=rateLimit({windowMs:60000,limit:30,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many Knowledge Vault changes. Try again shortly."}});
const labsWriteLimit=rateLimit({windowMs:60000,limit:30,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many Labs changes. Try again shortly."}});
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
function trusted(req,res,next){
 const host=req.get("host");
 const requestOrigin=config.NODE_ENV!=="production"&&host?`${req.protocol}://${host}`:null;
 if(!isTrustedOrigin(req.get("origin"),config.APP_ORIGIN,requestOrigin))return res.status(403).json({error:"Untrusted request origin."});
 next();
}
const schema=z.object({email:z.string().email().max(254),password:z.string().min(12).max(128)}).strict();
function validate(req,res,next){const p=schema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"Enter a valid email and password between 12 and 128 characters."});req.validated=p.data;next();}
const emailSchema=z.object({email:z.string().email().max(254)}).strict();
const recoveryTokenSchema=z.object({token:z.string().min(20).max(200)}).strict();
const passwordResetSchema=z.object({token:z.string().min(20).max(200),password:z.string().min(12).max(128)}).strict();
function validateEmail(req,res,next){const p=emailSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"Enter a valid email address."});req.validated=p.data;next();}
function validateRecoveryToken(req,res,next){const p=recoveryTokenSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"Enter a valid recovery token."});req.validated=p.data;next();}
function validatePasswordReset(req,res,next){const p=passwordResetSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"Enter a valid recovery token and a password between 12 and 128 characters."});req.validated=p.data;next();}
app.get("/health",async(_req,res)=>{try{await pool.query("SELECT 1");res.json({status:"ok",database:"connected"});}catch(error){console.error("Health check database query failed:",safeHealthError(error,config.DATABASE_URL));res.status(503).json({status:"unavailable"});}});
app.post("/api/auth/register",authLimit,trusted,validate,wrap(register));
app.post("/api/auth/login",authLimit,trusted,validate,wrap(login));
app.post("/api/auth/refresh",refreshLimit,trusted,wrap(refresh));
app.post("/api/auth/logout",trusted,wrap(logout));
app.get("/api/auth/recovery/status",wrap(recoveryStatus));
app.post("/api/auth/password-reset",recoveryLimit,trusted,validateEmail,wrap(requestPasswordReset));
app.post("/api/auth/password-reset/confirm",recoveryConfirmLimit,trusted,validatePasswordReset,wrap(confirmPasswordReset));
app.post("/api/auth/email-verification",authenticate,trusted,recoveryLimit,wrap(requestEmailVerification));
app.post("/api/auth/email-verification/confirm",recoveryConfirmLimit,trusted,validateRecoveryToken,wrap(confirmEmailVerification));
app.get("/api/auth/me",authenticate,me);
app.put("/api/auth/profile",authenticate,trusted,wrap(updateProfile));
app.get("/api/ceo/claim-status",authenticate,(req,res)=>{
 const claimEligible=Boolean(config.CEO_EMAIL&&config.CEO_SETUP_TOKEN&&req.user.role!=="ceo"&&req.user.email.trim().toLowerCase()===config.CEO_EMAIL);
 res.json({claimEligible});
});
app.post("/api/ceo/claim",authenticate,trusted,authLimit,wrap(claimCeo));
app.get("/api/ceo/status",authenticate,(req,res)=>{if(req.user.role!=="ceo")return res.status(403).json({error:"CEO access required."});res.json({role:"ceo",email:req.user.email,ownerOnly:true});});
app.get("/api/aether/status",authenticate,wrap(async(_req,res)=>res.json(await probeAetherCore())));
app.post("/api/aether/test",authenticate,trusted,providerLimit,wrap(async(_req,res)=>res.json(await testAetherCore())));
app.get("/api/research/status",authenticate,(req,res)=>res.json(researchProviderStatus()));
app.get("/api/finance/sec/status",authenticate,(_req,res)=>res.json(secProviderStatus()));
app.get("/api/finance/market/status",authenticate,(_req,res)=>res.json(marketDataStatus()));
app.get("/api/finance/market/quote/:symbol",authenticate,financeDataLimit,wrap(async(req,res)=>{const result=await getMarketQuote(req.params.symbol);res.json(result);}));
app.get("/api/finance/market/candles/:symbol",authenticate,financeDataLimit,wrap(async(req,res)=>{const range=z.enum(["30d","90d","1y"]).safeParse(req.query.range||"90d");if(!range.success)return res.status(400).json({error:"Choose a 30d, 90d or 1y chart range."});const result=await getMarketCandles(req.params.symbol,range.data);res.json(result);}));
app.get("/api/sports/status",authenticate,(_req,res)=>res.json(sportsDataStatus()));
app.get("/api/sports/leagues",authenticate,sportsDataLimit,wrap(async(_req,res)=>res.json(await listSports())));
app.get("/api/sports/:sport/odds",authenticate,sportsDataLimit,wrap(async(req,res)=>{const query=z.object({region:z.enum(["us","us2","uk","eu","au"]).default("us"),market:z.enum(["h2h","spreads","totals"]).default("h2h"),format:z.enum(["decimal","american"]).default("decimal")}).safeParse(req.query);if(!query.success)return res.status(400).json({error:"Invalid sports odds filters."});res.json(await getSportsOdds(req.params.sport,query.data));}));
app.get("/api/sports/:sport/scores",authenticate,sportsDataLimit,wrap(async(req,res)=>{const days=z.coerce.number().int().min(0).max(3).default(1).safeParse(req.query.daysFrom??1);if(!days.success)return res.status(400).json({error:"daysFrom must be from 0 to 3."});res.json(await getSportsScores(req.params.sport,days.data));}));
app.get("/api/finance/sec/:symbol",authenticate,financeDataLimit,wrap(async(req,res)=>{const symbol=z.string().regex(/^[A-Za-z0-9.-]{1,16}$/).safeParse(req.params.symbol);if(!symbol.success)return res.status(400).json({error:"Enter a valid US-listed ticker symbol."});const result=await getSecCompanyOverview(symbol.data);res.json(result);}));
app.get("/api/finance/sec/:symbol/facts",authenticate,financeDataLimit,wrap(async(req,res)=>{const symbol=z.string().regex(/^[A-Za-z0-9.-]{1,16}$/).safeParse(req.params.symbol);if(!symbol.success)return res.status(400).json({error:"Enter a valid US-listed ticker symbol."});const result=await getSecCompanyFundamentals(symbol.data);res.json(result);}));
app.post("/api/research/search",authenticate,trusted,researchLimit,wrap(async(req,res)=>{const body=z.object({query:z.string().trim().min(2).max(500),count:z.number().int().min(1).max(8).optional(),providers:z.array(z.enum(["brave","tavily","exa","wikipedia","openalex","github"])).max(6).optional()}).strict().safeParse(req.body);if(!body.success)return res.status(400).json({error:"Provide a query (2–500 characters), an optional result count (1–8), and supported providers."});const result=await searchResearch(body.data);res.json(result);}));
app.get("/api/providers",authenticate,wrap(listProviders));
app.get("/api/providers/models",authenticate,providerLimit,wrap(listModels));
app.post("/api/providers",authenticate,trusted,providerLimit,wrap(saveProvider));
app.delete("/api/providers/:provider",authenticate,trusted,providerLimit,wrap(removeProvider));
app.get("/api/integrations/external-ai",authenticate,providerLimit,wrap(async(_req,res)=>{
 const siteConfigured=Boolean(config.ADNYEUS_SITE_URL&&config.ADNYEUS_SITE_KEY);
 const status=externalAiIntegrationStatus({nemotronConfigured:Boolean(config.AETHER_MODEL_BASE_URL),adnyeusBridgeConfigured:Boolean(config.ADNYEUS_OLLAMA_URL),adnyeusSiteConfigured:siteConfigured});
 if(siteConfigured){
  try{
   const probe=await probeAdnyeusSite({url:config.ADNYEUS_SITE_URL,apiKey:config.ADNYEUS_SITE_KEY});
   status.adnyeus={...status.adnyeus,status:"local_text_bridge_reachable",connected:true,modelCount:probe.modelCount,mode:probe.mode,notice:probe.notice,liveHealthChecked:true};
  }catch(error){
   status.adnyeus={...status.adnyeus,connected:false,error:error.message,code:error.code,liveHealthChecked:true};
  }
 }else if(config.ADNYEUS_OLLAMA_URL){
  try{
   const probe=await probeAdnyeusLocalBridge({url:config.ADNYEUS_OLLAMA_URL});
   status.adnyeus={...status.adnyeus,status:"local_engine_reachable_not_adnyeus_verified",connected:true,modelCount:probe.modelCount,mode:probe.mode,notice:probe.notice,liveHealthChecked:true};
  }catch(error){
   status.adnyeus={...status.adnyeus,connected:false,error:error.message,code:error.code,liveHealthChecked:true};
  }
 }
 if(Boolean(config.ADNYEUS_SITE_URL)!==Boolean(config.ADNYEUS_SITE_KEY))status.adnyeus.configurationError="Set both ADNYEUS_SITE_URL and ADNYEUS_SITE_KEY to enable the text bridge.";
 res.json(status);
}));
app.get("/api/canva/callback",canvaLimit,wrap(canvaCallback));
app.get("/api/canva/status",authenticate,wrap(getCanvaStatus));
app.post("/api/canva/authorize",authenticate,trusted,canvaLimit,wrap(startCanvaAuthorization));
app.get("/api/canva/designs/:id/pages",authenticate,canvaLimit,wrap(getCanvaDesignPages));
app.get("/api/canva/designs",authenticate,canvaLimit,wrap(listCanvaDesigns));
app.put("/api/canva/context",authenticate,trusted,canvaLimit,wrap(updateCanvaContext));
app.delete("/api/canva",authenticate,trusted,canvaLimit,wrap(disconnectCanva));
app.post("/api/chat",authenticate,trusted,accountChatLimit,chatLimit,adnyeusProviderLimit,wrap(chat));
app.get("/api/conversations",authenticate,wrap(listConversations));
app.get("/api/conversations/:id",authenticate,wrap(getConversation));
app.put("/api/conversations/:id",authenticate,trusted,wrap(renameConversation));
app.delete("/api/conversations/:id",authenticate,trusted,wrap(deleteConversation));
app.get("/api/usage",authenticate,wrap(getUsage));
app.put("/api/usage/budget",authenticate,trusted,wrap(updateUsageBudget));
app.get("/api/security/events",authenticate,wrap(listSecurityEvents));
app.get("/api/knowledge",authenticate,wrap(listKnowledge));
app.post("/api/knowledge",authenticate,trusted,knowledgeWriteLimit,wrap(createKnowledge));
app.put("/api/knowledge/:id",authenticate,trusted,knowledgeWriteLimit,wrap(updateKnowledge));
app.delete("/api/knowledge/:id",authenticate,trusted,knowledgeWriteLimit,wrap(deleteKnowledge));
app.get("/api/labs/state",authenticate,wrap(getLabsState));
app.put("/api/labs/state",authenticate,trusted,labsWriteLimit,wrap(updateLabsState));
app.put("/api/labs/collection",authenticate,trusted,labsWriteLimit,wrap(updateLabsCollection));
app.put("/api/labs/preferences",authenticate,trusted,labsWriteLimit,wrap(updateLabsPreferences));
app.get("/api/knowledge/preferences",authenticate,wrap(getKnowledgePreferences));
app.put("/api/knowledge/preferences",authenticate,trusted,knowledgeWriteLimit,wrap(updateKnowledgePreferences));
app.get("/api/jarvis/preferences",authenticate,wrap(getPreferences));
app.put("/api/jarvis/preferences",authenticate,trusted,wrap(updatePreferences));
app.get("/api/jarvis/consents",authenticate,wrap(listConsents));
app.post("/api/jarvis/consents/:channel",authenticate,trusted,wrap(setConsent));
app.delete("/api/jarvis/consents/:channel",authenticate,trusted,wrap(revokeConsent));
app.post("/api/jarvis/phone/verification",authenticate,trusted,phoneVerificationLimit,wrap(startPhoneVerification));
app.post("/api/jarvis/phone/verification/confirm",authenticate,trusted,phoneVerificationLimit,wrap(confirmPhoneVerification));
app.post("/api/jarvis/preview",authenticate,trusted,phoneCallLimit,wrap(previewCall));
app.get("/api/jarvis/deliveries",authenticate,wrap(listDeliveries));
app.get(["/","/index.html"],wrap(async(_req,res)=>{
 const html=await readFile(join(here,"..","public","index.html"),"utf8");
 res.type("html").send(html.replaceAll("__AETHER_CSP_NONCE__",res.locals.cspNonce));
}));
app.use(express.static(join(here,"..","public"),{index:"index.html",fallthrough:true}));
app.use((e,_req,res,_next)=>{
 console.error("Unhandled API error:",e.message);
 const code=typeof e.code==="string"&&["AETHER_CORE_NOT_CONFIGURED","AETHER_CORE_UNREACHABLE","AETHER_CORE_MODEL_UNAVAILABLE","AETHER_CORE_UPSTREAM_ERROR","PROVIDER_BILLING_EXHAUSTED","PROVIDER_AUTH_FAILED","PROVIDER_RATE_LIMITED","PROVIDER_UNAVAILABLE","PROVIDER_UPSTREAM_ERROR","PROVIDER_RESPONSE_INVALID","CANVA_NOT_CONFIGURED","CANVA_NOT_CONNECTED","CANVA_AUTH_FAILED","CANVA_PERMISSION_DENIED","CANVA_RATE_LIMITED","CANVA_REAUTHENTICATION_REQUIRED","CANVA_TOKEN_FAILED","CANVA_CREDENTIALS_INVALID","CANVA_UNAVAILABLE","CANVA_UPSTREAM_ERROR","USAGE_LIMIT_EXCEEDED","USAGE_COST_LIMIT_EXCEEDED","USAGE_COST_RATES_REQUIRED","USAGE_RESERVATION_EXPIRED","NEMOTRON_MODEL_REQUIRED","NEMOTRON_MODEL_UNAVAILABLE","ADNYEUS_NOT_CONFIGURED","ADNYEUS_INVALID_CONFIGURATION","ADNYEUS_MODEL_INVALID","ADNYEUS_MESSAGE_TOO_LARGE","ADNYEUS_TOKEN_LIMIT","ADNYEUS_UNREACHABLE","ADNYEUS_UNAVAILABLE","ADNYEUS_AUTH_FAILED","ADNYEUS_RATE_LIMITED","ADNYEUS_BUSY","ADNYEUS_TIMEOUT","ADNYEUS_UPSTREAM_ERROR","ADNYEUS_RESPONSE_INVALID","ARTEX_GENERAL_AI_DISABLED","RECOVERY_EMAIL_NOT_CONFIGURED","RECOVERY_EMAIL_DELIVERY_FAILED"].includes(e.code)?e.code:undefined;
 const upstreamStatus=code&&Number.isInteger(e.upstreamStatus)?e.upstreamStatus:undefined;
 res.status(e.status||500).json({error:e.status?e.message:"Internal server error.",...(code?{code}:{}),...(upstreamStatus?{upstreamStatus}:{})});
});
const server=app.listen(config.PORT,()=>console.log(`AETHER API and web app listening on ${config.PORT}`));
const jarvisScheduler=setInterval(()=>{void runScheduledBriefings();},30000);
void runScheduledBriefings();
async function stop(){clearInterval(jarvisScheduler);server.close();await pool.end();}
process.on("SIGTERM",stop);process.on("SIGINT",stop);
