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

const app=express();
const here=dirname(fileURLToPath(import.meta.url));
app.disable("x-powered-by");
app.set("trust proxy",config.TRUST_PROXY_HOPS);
app.use(helmet());
app.use(cors({origin:config.APP_ORIGIN,credentials:true,methods:["GET","POST"],allowedHeaders:["Content-Type","Authorization"]}));
app.use(express.json({limit:"16kb"}));
app.use(cookieParser());
const authLimit=rateLimit({windowMs:900000,limit:10,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many authentication attempts. Try later."}});
const refreshLimit=rateLimit({windowMs:60000,limit:30,standardHeaders:"draft-8",legacyHeaders:false});
function trusted(req,res,next){if(req.get("origin")!==config.APP_ORIGIN)return res.status(403).json({error:"Untrusted request origin."});next();}
const schema=z.object({email:z.string().email().max(254),password:z.string().min(12).max(128)}).strict();
function validate(req,res,next){const p=schema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"Enter a valid email and password between 12 and 128 characters."});req.validated=p.data;next();}
app.get("/health",async(_req,res)=>{try{await pool.query("SELECT 1");res.json({status:"ok",database:"connected"});}catch{res.status(503).json({status:"unavailable"});}});
app.post("/api/auth/register",authLimit,trusted,validate,register);
app.post("/api/auth/login",authLimit,trusted,validate,login);
app.post("/api/auth/refresh",refreshLimit,trusted,refresh);
app.post("/api/auth/logout",trusted,logout);
app.get("/api/auth/me",authenticate,me);
app.use(express.static(join(here,"..","public"),{index:"index.html",fallthrough:true}));
app.use((e,_req,res,_next)=>{console.error("Unhandled API error:",e.message);res.status(500).json({error:"Internal server error."});});
const server=app.listen(config.PORT,()=>console.log(`AETHER API and web app listening on ${config.PORT}`));
async function stop(){server.close();await pool.end();}
process.on("SIGTERM",stop);process.on("SIGINT",stop);
