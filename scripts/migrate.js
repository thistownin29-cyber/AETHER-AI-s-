import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";
import pg from "pg";

if(!process.env.DATABASE_URL){
 console.error("DATABASE_URL is required.");
 process.exit(1);
}

const pool=new pg.Pool({
 connectionString:process.env.DATABASE_URL,
 ssl:process.env.DATABASE_SSL_MODE==="disable"?false:{rejectUnauthorized:false},
 max:1,
 connectionTimeoutMillis:10000
});

const root=dirname(fileURLToPath(import.meta.url));
const migrations=["../db/schema.sql","../db/ai-schema.sql","../db/jarvis-schema.sql","../db/ceo-schema.sql","../db/intelligence-schema.sql","../db/platform-schema.sql","../db/labs-schema.sql","../db/canva-schema.sql"];

try{
 const client=await pool.connect();
 try{
  for(const relativePath of migrations){
   const path=join(root,relativePath);
   const sql=await readFile(path,"utf8");
   await client.query("BEGIN");
   try{
    await client.query(sql);
    await client.query("COMMIT");
    console.log("Applied database migration:",relativePath);
   }catch(error){
    await client.query("ROLLBACK");
    throw new Error("Migration failed ("+relativePath+"): "+error.message);
   }
  }
 }finally{client.release();}
 console.log("AETHER database is ready.");
}catch(error){
 console.error("Database migration failed:",error.message);
 process.exitCode=1;
}finally{
 await pool.end();
}
