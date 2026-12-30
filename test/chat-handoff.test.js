import test from "node:test";
import assert from "node:assert/strict";
import {prepareChatHandoff} from "../public/chat-handoff.js";

function fixture(t,initialValue=""){
 const input={
  value:initialValue,
  events:0,
  focused:false,
  dispatchEvent(){this.events++;},
  focus(){this.focused=true;}
 };
 const navigation={clicks:0,click(){this.clicks++;}};
 const previous=globalThis.document;
 globalThis.document={querySelector(selector){
  if(selector==="#chat-input")return input;
  if(selector.includes("[data-section=\"chat-section\"]"))return navigation;
  return null;
 }};
 t.after(()=>{globalThis.document=previous;});
 return {input,navigation};
}

test("chat handoff fills an empty composer and opens the real chat section",t=>{
 const {input,navigation}=fixture(t);
 assert.equal(prepareChatHandoff("Research this request"),"filled");
 assert.equal(input.value,"Research this request");
 assert.equal(input.events,1);
 assert.equal(input.focused,true);
 assert.equal(navigation.clicks,1);
});

test("chat handoff preserves an existing draft, including whitespace",t=>{
 const {input,navigation}=fixture(t,"   ");
 assert.equal(prepareChatHandoff("Replacement prompt"),"preserved");
 assert.equal(input.value,"   ");
 assert.equal(input.events,0);
 assert.equal(input.focused,true);
 assert.equal(navigation.clicks,1);
});

test("chat handoff reports missing composer controls without throwing",t=>{
 const previous=globalThis.document;
 globalThis.document={querySelector(){return null;}};
 t.after(()=>{globalThis.document=previous;});
 assert.equal(prepareChatHandoff("prompt"),"missing");
});
