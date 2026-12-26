import test from "node:test";
import assert from "node:assert/strict";
import {routeAetherTask,buildAetherOrchestrationMessage} from "../src/orchestrator.js";

test("routes code and scripting requests to engineering",()=>{
 assert.equal(routeAetherTask("Write a Python scripting tool").lane,"coding");
});
test("routes trading and betting analysis to markets and probability",()=>{
 assert.equal(routeAetherTask("Calculate expected value for betting odds").lane,"quant");
 assert.equal(routeAetherTask("Review my crypto trading risk").lane,"quant");
});
test("routes mixed tasks into one primary lane with supporting lanes",()=>{
 const route=routeAetherTask("Research the latest data and build a Python analysis script");
 assert.equal(route.lane,"coding");
 assert.ok(route.secondary.includes("research"));
});
test("orchestration keeps one assistant identity and action safety",()=>{
 const result=buildAetherOrchestrationMessage("paper trading backtest");
 assert.match(result.message.content,/one coherent assistant/);
 assert.match(result.message.content,/per-action confirmation/);
});
