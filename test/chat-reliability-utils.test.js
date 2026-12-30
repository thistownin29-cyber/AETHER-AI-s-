import test from "node:test";
import assert from "node:assert/strict";
import {normalizeDraft,sameDraftRequest,conversationMarkdown} from "../public/chat-reliability-utils.js";

const conversationId="123e4567-e89b-42d3-a456-426614174000";

test("retains the submitted message and its request context",()=>{
 const draft=normalizeDraft({id:"draft-test",message:"  Hello AETHER  ",conversationId,provider:"aether",model:"local-model",mode:"deep",failed:true,savedAt:"2026-12-30T00:00:00.000Z"});
 assert.equal(draft.message,"Hello AETHER");
 assert.equal(draft.conversationId,conversationId);
 assert.equal(draft.provider,"aether");
 assert.equal(draft.model,"local-model");
 assert.equal(draft.mode,"deep");
 assert.equal(draft.failed,true);
});

test("retains Cloudflare model IDs in saved request context",()=>{
 const model="@cf/google/gemma-4-26b-a4b-it";
 const draft=normalizeDraft({message:"Hello",model});
 assert.equal(draft.model,model);
});

test("rejects empty drafts but preserves oversized text for recovery",()=>{
 assert.equal(normalizeDraft({message:"   "}),null);
 const oversized=normalizeDraft({message:"x".repeat(12001)});
 assert.equal(oversized.message.length,12001);
 assert.equal(normalizeDraft({message:42}),null);
});

test("falls back safely when saved request settings are invalid",()=>{
 const draft=normalizeDraft({id:"draft-test",message:"Hello",conversationId:"not-a-uuid",provider:"unknown",model:"bad model",mode:"unknown"});
 assert.equal(draft.conversationId,null);
 assert.equal(draft.provider,"auto");
 assert.equal(draft.mode,"unified");
 assert.equal(draft.model,undefined);
});

test("does not persist credentials or unrelated draft fields",()=>{
 const draft=normalizeDraft({id:"draft-test",message:"Hello",accessToken:true,password:true,sessionCookie:true});
 assert.equal(draft.accessToken,undefined);
 assert.equal(draft.password,undefined);
 assert.equal(draft.sessionCookie,undefined);
 assert.deepEqual(Object.keys(draft).sort(),["conversationId","failed","id","message","mode","provider","savedAt"]);
});

test("reuses idempotency only for identical failed request context",()=>{
 const draft=normalizeDraft({id:"draft-test",message:"Hello",provider:"aether",model:"local",idempotencyKey:"retry-key-123",failed:true});
 assert.equal(draft.idempotencyKey,"retry-key-123");
 assert.equal(sameDraftRequest(draft,{message:"Hello",provider:"aether",model:"local",mode:"unified"}),true);
 assert.equal(sameDraftRequest(draft,{message:"Changed",provider:"aether",model:"local",mode:"unified"}),false);
 assert.equal(sameDraftRequest(draft,{message:"Hello",provider:"auto",model:undefined,mode:"unified"}),false);
});

test("exports valid conversation messages as Markdown",()=>{
 const markdown=conversationMarkdown({conversation:{title:"Project plan"},messages:[
  {role:"user",content:"Hello"},
  {role:"assistant",content:"Hi there",provider:"aether",model:"local-model"},
  {role:"invalid",content:"do not export"}
 ]});
 assert.equal(markdown,"# Project plan\n\n## You\n\nHello\n\n## AETHER\n\n_aether · local-model_\n\nHi there");
});

test("export handles missing or malformed history without throwing",()=>{
 assert.equal(conversationMarkdown(null),"# AETHER conversation");
 assert.equal(conversationMarkdown({conversation:{title:"Empty"},messages:[null,{role:"user"}]}),"# Empty");
});
