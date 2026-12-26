import test from "node:test";
import assert from "node:assert/strict";
import {routeAetherTask,buildAetherOrchestrationMessage} from "../src/orchestrator.js";

test("routes code and scripting requests to engineering",()=>{
 assert.equal(routeAetherTask("Write a Python scripting tool").lane,"coding");
});
test("routes sports matchup requests to sports analytics",()=>{
 const route=routeAetherTask("Compare NBA team stats, injuries and matchup context for tonight");
 assert.equal(route.lane,"sports");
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
test("sports lane applies data freshness and no-wager rules",()=>{
 const result=buildAetherOrchestrationMessage("Analyze tonight football game odds");
 assert.equal(result.route.lane,"sports");
 assert.match(result.message.content,/SPORTS ANALYTICS LANE/);
 assert.match(result.message.content,/No wagers or money movement may be executed/);
});
