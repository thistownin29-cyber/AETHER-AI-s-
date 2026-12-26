import pg from "pg";
import {config} from "./config.js";

// Render PostgreSQL presents a certificate that is not trusted by Node's
// default CA bundle. Require TLS encryption while allowing Render's managed
// database certificate.
export const pool=new pg.Pool({connectionString:config.DATABASE_URL,ssl:config.NODE_ENV==="production"?{rejectUnauthorized:false}:undefined,max:10,idleTimeoutMillis:30000,connectionTimeoutMillis:5000});
pool.on("error",e=>console.error("Unexpected idle PostgreSQL client error:",e.message));
