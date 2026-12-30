import test from "node:test";
import assert from "node:assert/strict";
import {normalizeConversationTitle} from "../src/conversation-utils.js";

test("trims a valid conversation title",()=>{
 assert.equal(normalizeConversationTitle("  Launch plan  "),"Launch plan");
});

test("rejects empty and non-string conversation titles",()=>{
 for(const value of ["", "   ", null, undefined, 42])assert.equal(normalizeConversationTitle(value),null);
});

test("rejects titles over 80 characters",()=>{
 assert.equal(normalizeConversationTitle("x".repeat(80)),"x".repeat(80));
 assert.equal(normalizeConversationTitle("x".repeat(81)),null);
});

test("trims surrounding whitespace before validating control characters",()=>{
 assert.equal(normalizeConversationTitle("bad\n"),"bad");
 assert.equal(normalizeConversationTitle("bad\t"),"bad");
 assert.equal(normalizeConversationTitle("  Launch plan\n"),"Launch plan");
});

test("rejects control characters inside conversation titles",()=>{
 assert.equal(normalizeConversationTitle("bad\ntitle"),null);
 assert.equal(normalizeConversationTitle("bad\u0000title"),null);
 assert.equal(normalizeConversationTitle("bad\u0085title"),null);
 assert.equal(normalizeConversationTitle("bad\u2028title"),null);
});

test("counts Unicode characters rather than UTF-16 code units",()=>{
 assert.equal(normalizeConversationTitle("😀".repeat(80)),"😀".repeat(80));
 assert.equal(normalizeConversationTitle("😀".repeat(81)),null);
});
