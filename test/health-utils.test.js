import test from "node:test";
import assert from "node:assert/strict";
import {safeHealthError} from "../src/health-utils.js";

test("health errors are bounded and redact database credentials",()=>{
 const databaseUrl="postgresql://db-user:super-secret@db.internal:5432/aether";
 const error=new Error(`Connection failed for ${databaseUrl}; user=db-user; password=super-secret`);
 error.code="ECONNREFUSED";
 const result=safeHealthError(error,databaseUrl);
 assert.equal(result.code,"ECONNREFUSED");
 assert.equal(result.message.includes(databaseUrl),false);
 assert.equal(result.message.includes("db-user"),false);
 assert.equal(result.message.includes("super-secret"),false);
 assert.match(result.message,/\[redacted\]/);
 assert.ok(safeHealthError(new Error("x".repeat(1000)),databaseUrl).message.length<=500);
 const short=safeHealthError(new Error("user=u; password=x"),"postgresql://u:x@db.internal/aether");
 assert.equal(short.message.includes("user=u"),false);
 assert.equal(short.message.includes("password=x"),false);
});

test("health errors without details still have safe diagnostics",()=>{
 assert.deepEqual(safeHealthError(null,"not a URL"),{code:"UNKNOWN",message:"Unknown database error"});
});
