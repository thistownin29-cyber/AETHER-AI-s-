import test from "node:test";
import assert from "node:assert/strict";
import {buildVaultContext,validateVaultCitations,extractVaultCitationIndices} from "../src/knowledge-utils.js";

test("builds labeled context with note metadata",()=>{
 const vault=buildVaultContext([{id:"note-1",title:"AETHER plan",content:"Build the native model.",updated_at:"2026-12-26T12:00:00.000Z"}]);
 assert.match(vault.context,/\[V1\] AETHER plan/);
 assert.match(vault.context,/Build the native model/);
 assert.equal(vault.references[0].id,"note-1");
 assert.equal(vault.references[0].title,"AETHER plan");
});

test("caps total vault context size without exceeding the budget",()=>{
 const vault=buildVaultContext([
  {id:"1",title:"First",content:"A".repeat(100)},
  {id:"2",title:"Second",content:"B".repeat(100)}
 ],120);
 assert.ok(vault.context.length<=120);
 assert.equal(vault.references.length,1);
 assert.equal(vault.references[0].id,"1");
});

test("skips empty notes and safely handles unavailable timestamps",()=>{
 const vault=buildVaultContext([
  {id:"empty",title:"Empty",content:" "},
  {id:"valid",title:"Useful",content:"Keep this.",updated_at:"not-a-date"}
 ]);
 assert.equal(vault.references.length,1);
 assert.match(vault.context,/date unavailable/);
});

test("accepts only vault citation labels that exist in the supplied context",()=>{
 const result=validateVaultCitations("The project is active [V1]. See [V2].",1);
 assert.equal(result.text,"The project is active [V1]. See [unverified vault citation].");
 assert.deepEqual(result.invalid,["[V2]"]);
});

test("does not accept fabricated citations when no vault notes were supplied",()=>{
 const result=validateVaultCitations("This came from [V1].",0);
 assert.equal(result.text,"This came from [unverified vault citation].");
 assert.equal(result.invalid.length,1);
});

test("extracts only unique, positive Knowledge Vault citation indices",()=>{
 assert.deepEqual(extractVaultCitationIndices("Uses [V2], then [V1], repeats [V2], and ignores [V0] [V-1] [S1]."),[2,1]);
});

test("extracts valid vault citations after invalid citations have been replaced",()=>{
 const checked=validateVaultCitations("Valid [V1], invalid [V9], valid again [V2].",2);
 assert.deepEqual(extractVaultCitationIndices(checked.text),[1,2]);
});
