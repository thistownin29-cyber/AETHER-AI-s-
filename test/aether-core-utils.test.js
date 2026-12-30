import test from "node:test";
import assert from "node:assert/strict";
import {
 aetherModelCatalogUrl,
 aetherChatCompletionsUrl,
 extractAetherChatText,
 extractAetherModels,
 selectAetherModel,
 aetherModelFallback,
 resolveAetherModel,
 isSecureAetherModelUrl,
 isSecureAetherCatalogUrl
} from "../src/aether-core-utils.js";

test("maps only the known retired default with explicit compatibility metadata",()=>{
 const retired="@cf/qwen/qwen3-30b-a3b-fp8";
 const compatible="@cf/google/gemma-4-26b-a4b-it";
 assert.deepEqual(aetherModelFallback(retired),{from:retired,to:compatible,reason:"retired_2026-11-20"});
 assert.equal(resolveAetherModel(retired),compatible);
 assert.equal(resolveAetherModel(compatible),compatible);
 assert.equal(resolveAetherModel("custom-model"),"custom-model");
 assert.equal(aetherModelFallback(compatible),null);
});

test("normalizes an OpenAI-compatible model catalog endpoint",()=>{
 assert.equal(aetherModelCatalogUrl("http://127.0.0.1:11434/v1"),"http://127.0.0.1:11434/v1/models");
 assert.equal(aetherModelCatalogUrl("https://models.example/v1/models/"),"https://models.example/v1/models");
});

test("normalizes chat completions endpoint without duplicating its path",()=>{
 assert.equal(aetherChatCompletionsUrl("http://localhost:8000/v1/"),"http://localhost:8000/v1/chat/completions");
 assert.equal(aetherChatCompletionsUrl("https://models.example/v1/chat/completions/"),"https://models.example/v1/chat/completions");
});

test("extracts normal string content from OpenAI-compatible chat responses",()=>{
 assert.equal(extractAetherChatText({choices:[{message:{content:"AETHER online."}}]}),"AETHER online.");
});

test("extracts multipart text content without returning non-text parts",()=>{
 assert.equal(extractAetherChatText({choices:[{message:{content:[
  {type:"text",text:"First."},{type:"image"},{type:"text",text:"Second."}
 ]}}]}),"First.\nSecond.");
});

test("supports compatible Responses API output text payloads",()=>{
 assert.equal(extractAetherChatText({output:[{type:"message",content:[
  {type:"output_text",text:"Response text."}
 ]}]}),"Response text.");
});

test("returns an empty string for malformed or textless provider payloads",()=>{
 assert.equal(extractAetherChatText(null),undefined);
 assert.equal(extractAetherChatText({choices:[{message:{content:[{type:"image"}]}}]}),"");
 assert.equal(extractAetherChatText({choices:[]}),undefined);
});

test("normalizes and deduplicates models returned by an OpenAI-compatible host",()=>{
 const models=extractAetherModels({data:[
  {id:"gemma4:e2b",context_length:8192},
  {id:"llama3.2:3b"},
  {id:"gemma4:e2b"},
  {id:"models/qwen2.5-coder:7b"},
  {id:"bad model id"}
 ]});
 assert.deepEqual(models.map(model=>model.id),["gemma4:e2b","llama3.2:3b","qwen2.5-coder:7b"]);
 assert.equal(models.find(model=>model.id==="gemma4:e2b").contextLength,8192);
});

test("accepts a native models array and rejects malformed model identifiers",()=>{
 assert.deepEqual(extractAetherModels({models:[{name:"models/phi4-mini"}]}).map(model=>model.id),["phi4-mini"]);
 assert.deepEqual(extractAetherModels({data:[{id:""}]}),[]);
});

test("selects a configured specialist model for the classified task",()=>{
 const profiles={coding:"qwen-coder",research:"deepseek-r1",quant:"finance-model"};
 assert.equal(selectAetherModel("coding",undefined,"general-model",profiles),"qwen-coder");
 assert.equal(selectAetherModel("research",undefined,"general-model",profiles),"deepseek-r1");
 assert.equal(selectAetherModel("quant",undefined,"general-model",profiles),"finance-model");
});

test("falls back to the default model when a specialist is not configured",()=>{
 assert.equal(selectAetherModel("sports",undefined,"general-model",{}),"general-model");
 assert.equal(selectAetherModel("general",undefined,"general-model",{general:"ignored"}),"general-model");
});

test("an explicit user-selected model always overrides specialist routing",()=>{
 assert.equal(selectAetherModel("coding","manual-model","general-model",{coding:"specialist-model"}),"manual-model");
});

test("normalizes capability labels but never invents a model identifier",()=>{
 assert.equal(selectAetherModel("Code Review",undefined,"default-model",{"codereview":"review-model"}),"review-model");
 assert.equal(selectAetherModel("unknown",undefined,"default-model",{}),"default-model");
});

test("allows HTTPS remote inference endpoints and loopback-only HTTP development",()=>{
 assert.equal(isSecureAetherModelUrl("https://models.example/v1"),true);
 assert.equal(isSecureAetherModelUrl("http://localhost:11434/v1"),true);
 assert.equal(isSecureAetherModelUrl("http://127.0.0.1:11434/v1"),true);
 assert.equal(isSecureAetherModelUrl("http://[::1]:11434/v1"),true);
});

test("rejects remote plaintext inference, embedded credentials and URL query data",()=>{
 assert.equal(isSecureAetherModelUrl("http://192.168.1.20:11434/v1"),false);
 assert.equal(isSecureAetherModelUrl("http://models.example/v1"),false);
 assert.equal(isSecureAetherModelUrl("https://user:secret@models.example/v1"),false);
 assert.equal(isSecureAetherModelUrl("https://models.example/v1?token=secret"),false);
 assert.equal(isSecureAetherModelUrl("https://models.example/v1#fragment"),false);
 assert.equal(isSecureAetherModelUrl("ftp://models.example/v1"),false);
 assert.equal(isSecureAetherModelUrl("not a url"),false);
});


test("parses Cloudflare AI catalog result records",()=>{
 const models=extractAetherModels({result:[
  {model_id:"@cf/openai/gpt-oss-20b",name:"GPT OSS 20B"},
  {model_id:"@cf/google/gemma-4-26b-a4b-it",name:"Gemma 4 26B"},
  {model_id:"invalid model id",name:"Bad"}
 ]});
 assert.deepEqual(models.map(model=>model.id),["@cf/google/gemma-4-26b-a4b-it","@cf/openai/gpt-oss-20b"]);
});


test("allows secure Cloudflare catalog URLs with query parameters",()=>{
 assert.equal(isSecureAetherCatalogUrl("https://api.cloudflare.com/client/v4/accounts/abc/ai/models/search?task=Text%20Generation"),true);
 assert.equal(isSecureAetherCatalogUrl("http://api.cloudflare.com/client/v4/accounts/abc/ai/models/search?task=Text%20Generation"),false);
 assert.equal(isSecureAetherCatalogUrl("https://user:secret@models.example/catalog"),false);
 assert.equal(isSecureAetherCatalogUrl("https://models.example/catalog#fragment"),false);
});
