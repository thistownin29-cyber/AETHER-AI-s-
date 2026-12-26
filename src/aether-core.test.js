import test from "node:test";
import assert from "node:assert/strict";
import {aetherModelCatalogUrl,aetherChatCompletionsUrl,extractAetherChatText} from "./aether-core-utils.js";

test("builds a model catalog probe URL from an OpenAI-compatible base",()=>{
 assert.equal(aetherModelCatalogUrl("http://127.0.0.1:11434/v1"),"http://127.0.0.1:11434/v1/models");
 assert.equal(aetherModelCatalogUrl("https://models.example/v1/"),"https://models.example/v1/models");
});
test("builds a chat completions URL without duplicating an existing endpoint",()=>{
 assert.equal(aetherChatCompletionsUrl("http://127.0.0.1:11434/v1"),"http://127.0.0.1:11434/v1/chat/completions");
 assert.equal(aetherChatCompletionsUrl("https://models.example/v1/chat/completions"),"https://models.example/v1/chat/completions");
});
test("extracts text from string and multipart chat completion responses",()=>{
 assert.equal(extractAetherChatText({choices:[{message:{content:"AETHER response"}}]}),"AETHER response");
 assert.equal(extractAetherChatText({choices:[{message:{content:[{type:"text",text:"Part one"},{type:"text",text:"Part two"}]}}]}),"Part one\\nPart two");
 assert.equal(extractAetherChatText({choices:[]}),undefined);
});
