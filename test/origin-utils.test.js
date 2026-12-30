import test from "node:test";
import assert from "node:assert/strict";
import {isTrustedOrigin} from "../src/origin-utils.js";

test("origin checks normalize URL default ports and trailing slashes",()=>{
 assert.equal(isTrustedOrigin("https://example.com/","https://example.com","http://internal:3000"),true);
 assert.equal(isTrustedOrigin("http://127.0.0.1:3000/","https://example.com","http://127.0.0.1:3000"),true);
});

test("origin checks reject missing, malformed, null, and unrelated origins",()=>{
 for(const origin of [undefined,null,"","null","not a URL","https://attacker.example","https://example.com/private/path"]){
  assert.equal(isTrustedOrigin(origin,"https://example.com","http://127.0.0.1:3000"),false,origin);
 }
});

test("request origin fallback does not trust a different host",()=>{
 assert.equal(isTrustedOrigin("https://attacker.example","https://example.com","https://example.com"),false);
 assert.equal(isTrustedOrigin("https://example.com","https://configured.example","https://example.com"),true);
});
