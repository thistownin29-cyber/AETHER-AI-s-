import test from "node:test";
import assert from "node:assert/strict";
import {briefingConsentAllows} from "../src/jarvis-consent.js";

const inApp={enabled:true,briefing_enabled:true};
const voice={enabled:true,briefing_enabled:true,verified_at:new Date().toISOString(),voice_provider:"twilio",destination_encrypted:"encrypted-destination"};

test("in-app briefings require current consent, schedule enablement, and a processing job",()=>{
 assert.equal(briefingConsentAllows({channel:"in_app",consent:inApp,jobStatus:"processing"}),true);
 assert.equal(briefingConsentAllows({channel:"in_app",consent:{...inApp,enabled:false},jobStatus:"processing"}),false);
 assert.equal(briefingConsentAllows({channel:"in_app",consent:{...inApp,briefing_enabled:false},jobStatus:"processing"}),false);
 assert.equal(briefingConsentAllows({channel:"in_app",consent:inApp,jobStatus:"cancelled"}),false);
});

test("voice briefings require current verification, Twilio, and an encrypted destination",()=>{
 assert.equal(briefingConsentAllows({channel:"voice",consent:voice,jobStatus:"processing"}),true);
 for(const consent of [
  {...voice,verified_at:null},
  {...voice,voice_provider:"none"},
  {...voice,destination_encrypted:null},
  {...voice,revoked_at:new Date().toISOString()},
  {...voice,enabled:false},
  {...voice,briefing_enabled:false}
 ])assert.equal(briefingConsentAllows({channel:"voice",consent,jobStatus:"processing"}),false);
});

test("unsupported channels and missing consent fail closed",()=>{
 assert.equal(briefingConsentAllows({channel:"email",consent:inApp,jobStatus:"processing"}),false);
 assert.equal(briefingConsentAllows({channel:"in_app",consent:null,jobStatus:"processing"}),false);
 assert.equal(briefingConsentAllows({channel:"in_app",consent:inApp}),false);
});
