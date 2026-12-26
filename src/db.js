import pg from "pg";
import {config} from "./config.js";
export const pool=new pg.Pool({connectionString:config.DATABASE_URL,ssl:config.NODE_ENV==="production"?{rejectUnauthorized:true}:undefined,max:10,idleTimeoutMillis:30000,connectionTimeoutMillis:5000});
pool.on("error",e=>console.error("Unexpected idle PostgreSQL client error:",e.message));
