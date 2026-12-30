import test from "node:test";
import assert from "node:assert/strict";
import {chunkText,estimateTokens,normalizeIdempotencyKey,normalizeTags,safeMetadata} from "../src/platform-utils.js";

test("idempotency keys and request metadata are bounded",()=>{
 assert.equal(normalizeIdempotencyKey(" retry-key-123 "),"retry-key-123");
 assert.equal(normalizeIdempotencyKey("short"),null);
 assert.equal(normalizeIdempotencyKey("bad key"),null);
 assert.deepEqual(normalizeTags([" Research ","research","AI"]),["research","ai"]);
 assert.throws(()=>normalizeTags(["not valid!"]),/letters, numbers/);
 assert.deepEqual(safeMetadata({source:"web",count:2,private:null,"bad key":"discard"}),{source:"web",count:2});
});

test("token estimates and document chunks have deterministic bounds",()=>{
 assert.equal(estimateTokens("12345678"),2);
 assert.equal(estimateTokens(null),0);
 const chunks=chunkText("A paragraph with enough words to split.\n\nAnother paragraph.",{maxChunk:25,overlap:5});
 assert.ok(chunks.length>1);
 assert.ok(chunks.every(chunk=>chunk.length<=12000));
 assert.throws(()=>chunkText("bad\u0000text"),/control characters/);
});
