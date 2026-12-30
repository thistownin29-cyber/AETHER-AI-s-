import {test,expect} from "@playwright/test";
import {mockAetherApi} from "./fixtures.js";

const providers=[
 {id:"aether",label:"AETHER Core",defaultModel:"local-model",isNative:true,connected:true,configured:true,reachable:true,setupRequired:false,hasKey:false},
 {id:"openai",label:"OpenAI",defaultModel:"gpt-test",isNative:false,connected:true,configured:true,hasKey:true,consented:true},
 {id:"anthropic",label:"Claude",defaultModel:"claude-test",isNative:false,connected:false,configured:false,hasKey:false,consented:false}
];

test("workspace handoffs preserve drafts and provider metrics count Core once",async({page})=>{
 await page.setViewportSize({width:1440,height:1000});
 const errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 await page.addInitScript(({key,value})=>{
  try{localStorage.setItem(key,value);}catch{}
 },{
  key:"aether:design@example.com:projects",
  value:JSON.stringify([{id:"project-1",name:"Launch plan",description:"Prepare a safe release",createdAt:new Date().toISOString()}])
 });
 await mockAetherApi(page,{providers});
 await page.goto("/");
 await page.locator("#workspace-view").waitFor({state:"visible"});
 await expect(page.locator("#provider-list .provider-row")).toHaveCount(3);
 await expect(page.locator("#metric-providers")).toHaveText("2");
 await expect(page.locator("#module-live-state")).toContainText("2 PROVIDERS CONNECTED");

 await page.locator("#chat-input").fill("Keep this existing draft");
 await page.locator('.side-nav [data-section="projects-section"]').click();
 await page.locator("#project-list .project-card").waitFor();
 await page.locator("#project-list .project-card").getByRole("button",{name:"Open in chat"}).click();
 await expect(page.locator("#chat-section")).toBeVisible();
 await expect(page.locator("#chat-input")).toHaveValue("Keep this existing draft");

 await page.locator("#chat-input").fill("");
 await page.locator('.side-nav [data-section="projects-section"]').click();
 await page.locator("#project-list .project-card").getByRole("button",{name:"Open in chat"}).click();
 await expect(page.locator("#chat-input")).toHaveValue(/Help me work on the project: Launch plan/);
 expect(errors).toEqual([]);
});

test("a stale model catalog response cannot replace the newly selected provider",async({page})=>{
 const catalogProviders=providers.map(provider=>provider.id==="anthropic"?{...provider,connected:true,configured:true,hasKey:true,consented:true}:provider);
 await mockAetherApi(page,{providers:catalogProviders});
 let releaseSlow,slowResponseSeen;
 const slowGate=new Promise(resolve=>{releaseSlow=resolve;});
 const slowFinished=new Promise(resolve=>{slowResponseSeen=resolve;});
 await page.route("**/api/providers/models**",async route=>{
  const provider=new URL(route.request().url()).searchParams.get("provider");
  if(provider==="openai"){
   await slowGate;
   await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({models:[{id:"gpt-test",name:"Slow OpenAI"}]})});
   slowResponseSeen();
   return;
  }
  if(provider==="anthropic"){
   await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({models:[{id:"claude-test",name:"Fast Claude"}]})});
   return;
  }
  await route.fulfill({status:400,contentType:"application/json",body:JSON.stringify({error:"Unexpected provider"})});
 });
 await page.goto("/");
 await page.locator("#workspace-view").waitFor({state:"visible"});
 await page.locator("#model-sheet-toggle").click();
 await page.locator("#provider-select").selectOption("openai");
 await page.locator("#provider-select").selectOption("anthropic");
 await expect(page.locator(".module-model strong")).toHaveText("Claude models");
 await expect(page.locator("#model-options option")).toHaveCount(1);
 await expect(page.locator("#model-options option").first()).toHaveAttribute("value","claude-test");
 await expect(page.locator("#model-id")).toHaveValue("claude-test");
 const slowResponse=page.waitForResponse(response=>new URL(response.url()).searchParams.get("provider")==="openai"&&response.status()===200);
 releaseSlow();
 await slowResponse;
 await slowFinished;
 await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,0)));
 await expect(page.locator(".module-model strong")).toHaveText("Claude models");
 await expect(page.locator("#model-options option")).toHaveCount(1);
 await expect(page.locator("#model-options option").first()).toHaveAttribute("value","claude-test");
});

test("finance AI review sends one request and preserves the chat draft",async({page})=>{
 await page.setViewportSize({width:1440,height:1000});
 await mockAetherApi(page,{providers});
 let chatRequests=0,requestBody;
 await page.route("**/api/chat",async route=>{
  chatRequests++;
  requestBody=JSON.parse(route.request().postData()||"{}");
  await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({reply:"Mocked risk review"})});
 });
 await page.goto("/");
 await page.locator("#workspace-view").waitFor({state:"visible"});
 await page.locator("#chat-input").fill("Keep this chat draft");
 await page.locator('.tactical-dock [data-tactical-target="trading-section"]').click();
 await expect(page.locator("#trading-section")).toBeVisible();
 await page.locator("#finance-ai-question").fill("Review this hypothetical risk scenario");
 await page.locator("#finance-ai-review").click();
 await expect(page.locator("#finance-ai-result")).toHaveText("Mocked risk review");
 await expect(page.locator("#finance-ai-status")).toContainText("Analysis complete");
 await expect(page.locator("#chat-input")).toHaveValue("Keep this chat draft");
 await expect(page.locator("#trading-section")).toBeVisible();
 expect(chatRequests).toBe(1);
 expect(requestBody.message).toContain("Review this hypothetical risk scenario");
 expect(requestBody.message).toContain("not personalized financial advice");
});
