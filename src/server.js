import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import {rateLimit} from "express-rate-limit";
import {z} from "zod";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";
import {config} from "./config.js";
import {pool} from "./db.js";
import {register,login,refresh,logout,authenticate,me} from "./auth.js";
import {listProviders,saveProvider,removeProvider} from "./providers.js";
import {chat,listConversations,getConversation,deleteConversation,usage} from "./chat.js";

const app=express();
const here=dirname(fileURLToPath(import.meta.url));
app.disable("x-powered-by");
app.set("trust proxy",config.TRUST_PROXY_HOPS);
app.use(helmet());
app.use(cors({origin:config.APP_ORIGIN,credentials:true,methods:["GET","POST","DELETE"],allowedHeaders:["Content-Type","Authorization"]}));
app.use(express.json({limit:"20kb"}));
app.use(cookieParser());
const authLimit=rateLimit({windowMs:900000,limit:10,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many authentication attempts. Try later."}});
const refreshLimit=rateLimit({windowMs:60000,limit:30,standardHeaders:"draft-8",legacyHeaders:false});
const chatLimit=rateLimit({windowMs:60000,limit:20,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many chat requests. Slow down for a moment."}});
const providerLimit=rateLimit({windowMs:60000,limit:5,standardHeaders:"draft-8",legacyHeaders:false});
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
function trusted(req,res,next){if(req.get("origin")!==config.APP_ORIGIN)return res.status(403).json({error:"Untrusted request origin."});next();}
const schema=z.object({email:z.string().email().max(254),password:z.string().min(12).max(128)}).strict();
function validate(req,res,next){const p=schema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"Enter a valid email and password between 12 and 128 characters."});req.validated=p.data;next();}
app.get("/health",async(_req,res)=>{try{await pool.query("SELECT 1");res.json({status:"ok",database:"connected"});}catch{res.status(503).json({status:"unavailable"});}});
app.post("/api/auth/register",authLimit,trusted,validate,register);
app.post("/api/auth/login",authLimit,trusted,validate,login);
app.post("/api/auth/refresh",refreshLimit,trusted,refresh);
app.post("/api/auth/logout",trusted,logout);
app.get("/api/auth/me",authenticate,me);
app.get("/api/providers",authenticate,wrap(listProviders));
app.post("/api/providers",authenticate,trusted,providerLimit,wrap(saveProvider));
app.delete("/api/providers/:provider",authenticate,trusted,providerLimit,wrap(removeProvider));
app.post("/api/chat",authenticate,trusted,chatLimit,wrap(chat));
app.get("/api/conversations",authenticate,wrap(listConversations));
app.get("/api/conversations/:id",authenticate,wrap(getConversation));
app.delete("/api/conversations/:id",authenticate,trusted,wrap(deleteConversation));
app.get("/api/usage",authenticate,wrap(usage));
app.use(express.static(join(here,"..","public"),{index:"index.html",fallthrough:true}));
app.use((e,_req,res,_next)=>{console.error("Unhandled API error:",e.message);res.status(e.status||500).json({error:e.status?e.message:"Internal server error."});});
const server=app.listen(config.PORT,()=>console.log(`AETHER API and web app listening on ${config.PORT}`));
async function stop(){server.close();await pool.end();}
process.on("SIGTERM",stop);process.on("SIGINT",stop);
