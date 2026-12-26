import test from "node:test";
import assert from "node:assert/strict";
import {isSensitiveFile,redactSecrets} from "../public/code-security.js";

test("identifies common credential and private-key files",()=>{
 for(const name of [".env",".env.production","secrets.json","credentials.json","id_rsa","keys/server.pem","private.key","cert.p12"])assert.equal(isSensitiveFile(name),true,name);
 for(const name of ["src/app.js","README.md","package.json","src/config.example.js"])assert.equal(isSensitiveFile(name),false,name);
});
test("normalizes Windows paths before checking sensitive filenames",()=>{
 assert.equal(isSensitiveFile("config\\\\.env"),true);
 assert.equal(isSensitiveFile("keys\\\\private.key"),true);
});
test("redacts common API tokens and credential assignments",()=>{
 const source='const api_key = "super-secret-value-123";\\nconst token = "ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456";\\nconst auth = "Bearer abcdefghijklmnopqrstuvwxyz123456";';
 const result=redactSecrets(source);
 assert.doesNotMatch(result,/super-secret-value-123/);
 assert.doesNotMatch(result,/ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456/);
 assert.doesNotMatch(result,/Bearer abcdefghijklmnopqrstuvwxyz123456/);
 assert.match(result,/\\[REDACTED\\]/);
 assert.match(result,/\\[REDACTED TOKEN\\]/);
});
test("redacts PEM private-key blocks",()=>{
 const source="-----BEGIN RSA PRIVATE KEY-----\\nsecret-material\\n-----END RSA PRIVATE KEY-----";
 assert.equal(redactSecrets(source),"[REDACTED PRIVATE KEY]");
});
