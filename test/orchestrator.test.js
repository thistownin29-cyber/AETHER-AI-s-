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

test("routes market-specific work to quantitative analysis and preserves mixed context",()=>{
 const route=routeAetherTask("Build a Python script to backtest a crypto portfolio and calculate betting odds");
 assert.equal(route.lane,"coding");
 assert.ok(route.secondary.includes("quant"));
});
test("quantitative lane warns about uncertain returns and disabled money movement",()=>{
 const result=buildAetherOrchestrationMessage("Review a trading strategy and betting bankroll");
 assert.equal(result.route.lane,"quant");
 assert.match(result.message.content,/potentially loss-making/);
 assert.match(result.message.content,/Never fabricate quotes, odds, backtests or performance/);
 assert.match(result.message.content,/money movement disabled/);
});
test("unrelated prompts use general intelligence",()=>{
 assert.equal(routeAetherTask("Tell me a short bedtime story").lane,"creative");
 assert.equal(routeAetherTask("What is the capital of France?").lane,"general");
});

test("recognizes plural finance and betting terms",()=>{
 for(const prompt of ["Review my stocks and options","Compare trading strategies","Analyze my bets and bankroll"])assert.equal(routeAetherTask(prompt).lane,"quant",prompt);
});
