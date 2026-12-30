import test from "node:test";
import assert from "node:assert/strict";
import {hasLiveDataChatResponse} from "../scripts/ui-contract-utils.js";

test("live data contract requires response extraction and rendering",()=>{
 const extraction="const liveSources=Array.isArray(data.liveData?.sources)?data.liveData.sources:[];";
 assert.equal(hasLiveDataChatResponse(extraction+"liveSources.length"),true);
 assert.equal(hasLiveDataChatResponse("liveSources.length"),false);
 assert.equal(hasLiveDataChatResponse(extraction),false);
 assert.equal(hasLiveDataChatResponse(null),false);
});
