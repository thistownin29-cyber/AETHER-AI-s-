import test from "node:test";
import assert from "node:assert/strict";
import {
 aetherModelCatalogUrl,
 aetherChatCompletionsUrl,
 extractAetherChatText,
 extractAetherModels
} from "../src/aether-core-utils.js";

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
