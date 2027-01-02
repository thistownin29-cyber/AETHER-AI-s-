import "dotenv/config";
import { z } from "zod";
import {isSecureAetherModelUrl,isSecureAetherCatalogUrl} from "./aether-core-utils.js";
import {isSafeAdnyeusBridgeUrl} from "./external-ai.js";
import {isSafeAdnyeusSiteUrl} from "./adnyeus.js";

const schema=z.object({
 NODE_ENV:z.enum(["development","test","production"]).default("development"),
 PORT:z.coerce.number().int().positive().default(3000),
 DATABASE_URL:z.string().min(1),
 JWT_SECRET:z.string().min(32),
 JWT_ISSUER:z.string().url(),
 JWT_AUDIENCE:z.string().min(1),
 APP_ORIGIN:z.string().url().transform(value=>new URL(value).origin),
 CEO_EMAIL:z.preprocess(v=>typeof v==="string"?v.trim().toLowerCase():v,z.string().email().optional()),
 CEO_SETUP_TOKEN:z.preprocess(v=>v===""?undefined:v,z.string().min(32).optional()),
 CREDENTIAL_ENCRYPTION_KEY:z.string().regex(/^[0-9a-fA-F]{64}$/).optional(),
 CANVA_CLIENT_ID:z.preprocess(v=>v===""?undefined:v,z.string().trim().min(1).max(200).regex(/^[^\s\r\n]+$/,"Canva client ID must be a single value").optional()),
 CANVA_CLIENT_SECRET:z.preprocess(v=>v===""?undefined:v,z.string().min(8).max(500).regex(/^[^\r\n]+$/,"Canva client secret must be a single line").optional()),
 CANVA_REDIRECT_URI:z.preprocess(v=>v===""?undefined:v,z.string().url().max(500).refine(value=>{try{const url=new URL(value);return !url.username&&!url.password&&!url.search&&!url.hash;}catch{return false;}},"Canva redirect URI must be an absolute URL without credentials, query parameters, or fragments.").optional()),
 RECOVERY_EMAIL_API_KEY:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(500).regex(/^[^\r\n]+$/,"Recovery API key must be a single line").optional()),
 RECOVERY_EMAIL_FROM:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(200).regex(/^[^\r\n]+$/,"Recovery sender must be a single line").optional()),
 RECOVERY_TOKEN_TTL_MINUTES:z.coerce.number().int().min(5).max(1440).default(30),
 AI_COST_RATES_JSON:z.preprocess(v=>v===""?undefined:v,z.string().max(10000).optional()),
 BRAVE_SEARCH_API_KEY:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(500).optional()),
 TAVILY_API_KEY:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(500).optional()),
 EXA_API_KEY:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(500).optional()),
 SEC_USER_AGENT:z.preprocess(v=>v===""?undefined:v,z.string().min(10).max(200).optional()),
 FINNHUB_API_KEY:z.preprocess(v=>v===""?undefined:v,z.string().min(8).max(500).optional()),
 ODDS_API_KEY:z.preprocess(v=>v===""?undefined:v,z.string().min(8).max(500).optional()),
 AETHER_MODEL_BASE_URL:z.preprocess(v=>v===""?undefined:v,z.string().url().refine(isSecureAetherModelUrl,"Use HTTPS for remote inference hosts; HTTP is allowed only for localhost. Do not embed credentials or query parameters.").optional()),
 AETHER_MODEL_API_KEY:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(500).optional()),
 AETHER_MODEL_CATALOG_URL:z.preprocess(v=>v===""?undefined:v,z.string().url().refine(isSecureAetherCatalogUrl,"Use HTTPS for remote model catalog URLs without embedded credentials or fragments.").optional()),
 AETHER_MODEL_NAME:z.string().min(1).max(100).regex(/^@?[a-zA-Z0-9._:/-]+$/).default("qwen3.5:4b"),
 AETHER_NEMOTRON_MODEL_NAME:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(100).regex(/^@?[a-zA-Z0-9._:/-]+$/).optional()),
 ADNYEUS_OLLAMA_URL:z.preprocess(v=>v===""?undefined:v,z.string().url().refine(isSafeAdnyeusBridgeUrl,"Use a loopback-only HTTP Ollama base URL without credentials, query parameters, or a path.").optional()),
 ADNYEUS_SITE_URL:z.preprocess(v=>v===""?undefined:v,z.string().url().refine(isSafeAdnyeusSiteUrl,"Use the loopback-only Adnyeus /v1 base URL without credentials, query parameters, or another path.").optional()),
 ADNYEUS_SITE_KEY:z.preprocess(v=>v===""?undefined:v,z.string().min(32).max(500).regex(/^\S+$/,"Adnyeus bridge keys cannot contain whitespace.").optional()),
 AETHER_MODEL_CODING:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(100).regex(/^@?[a-zA-Z0-9._:/-]+$/).optional()),
 AETHER_MODEL_RESEARCH:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(100).regex(/^@?[a-zA-Z0-9._:/-]+$/).optional()),
 AETHER_MODEL_QUANT:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(100).regex(/^@?[a-zA-Z0-9._:/-]+$/).optional()),
 AETHER_MODEL_SPORTS:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(100).regex(/^@?[a-zA-Z0-9._:/-]+$/).optional()),
 AETHER_MODEL_CREATIVE:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(100).regex(/^@?[a-zA-Z0-9._:/-]+$/).optional()),
 AETHER_MODEL_PLANNING:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(100).regex(/^@?[a-zA-Z0-9._:/-]+$/).optional()),
 AETHER_MODEL_ANALYSIS:z.preprocess(v=>v===""?undefined:v,z.string().min(1).max(100).regex(/^@?[a-zA-Z0-9._:/-]+$/).optional()),
 AETHER_MODEL_TIMEOUT_MS:z.coerce.number().int().min(5000).max(180000).default(60000),
 TRUST_PROXY_HOPS:z.coerce.number().int().min(0).max(5).default(0),
 ACCESS_TOKEN_TTL_SECONDS:z.coerce.number().int().min(60).max(3600).default(900),
 REFRESH_TOKEN_TTL_DAYS:z.coerce.number().int().min(1).max(90).default(30),
 JARVIS_GLOBAL_CALLS_PER_DAY:z.coerce.number().int().min(1).max(500).default(50),
 JARVIS_SCHEDULER_ENABLED:z.enum(["true","false"]).default("false").transform(v=>v==="true"),
 TWILIO_ACCOUNT_SID:z.preprocess(v=>v===""?undefined:v,z.string().regex(/^AC[0-9a-fA-F]{32}$/).optional()),
 TWILIO_API_KEY_SID:z.preprocess(v=>v===""?undefined:v,z.string().regex(/^SK[0-9a-fA-F]{32}$/).optional()),
 TWILIO_API_KEY_SECRET:z.preprocess(v=>v===""?undefined:v,z.string().min(20).optional()),
 TWILIO_VERIFY_SERVICE_SID:z.preprocess(v=>v===""?undefined:v,z.string().regex(/^VA[0-9a-fA-F]{32}$/).optional()),
 TWILIO_CALLER_ID:z.preprocess(v=>v===""?undefined:v,z.string().regex(/^\+[1-9]\d{7,14}$/).optional())
});
const parsed=schema.safeParse(process.env);
if(!parsed.success){console.error("Invalid environment configuration:",parsed.error.flatten().fieldErrors);process.exit(1);}
export const config={...parsed.data,jwtSecret:new TextEncoder().encode(parsed.data.JWT_SECRET),secureCookies:parsed.data.NODE_ENV==="production"};
