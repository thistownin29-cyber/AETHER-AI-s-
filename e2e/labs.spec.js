import {test,expect} from "@playwright/test";
import {mockAetherApi} from "./fixtures.js";

const provider={id:"aether",label:"AETHER Core",defaultModel:"test-model",connected:true,configured:true,reachable:true,isNative:true};
async function openLabs(page){
 await page.locator("#workspace-view").waitFor({state:"visible"});
 const labsButton=page.locator('.side-nav [data-section="labs-section"]');
 if(!(await labsButton.isVisible()))await page.locator("#sidebar-toggle").click();
 await labsButton.click();
 await expect(page.locator("#labs-section")).toBeVisible();
}
async function mockLiveCatalog(page,captured){
 await page.route("**/api/providers",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({providers:[provider]})}));
 await page.route(/\/api\/providers\/models/,route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({provider:"aether",models:[{id:"test-model",name:"Test model"}]})}));
 await page.route("**/api/chat",async route=>{captured.push(route.request().postDataJSON());await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({reply:"Real mock Labs response",provider:"aether",model:"test-model"})});});
}

test("Labs prompt and workflow workspaces persist and navigate with real saved records",async({page})=>{
 await mockAetherApi(page);await page.goto("/");await openLabs(page);
 await expect(page.locator('[data-labs-tab]').first()).toHaveAttribute("aria-selected","true");
 await page.locator('[data-labs-tab="prompt"]').click();
 await page.locator("#labs-prompt-goal").fill("Ship a safe release");
 await page.locator("#labs-prompt-form").evaluate(form=>form.requestSubmit());
 await expect(page.locator("#labs-prompt-a")).toHaveValue(/Ship a safe release/);
 await page.locator("#labs-optimize-prompt").click();
 await expect(page.locator("#labs-prompt-b")).toHaveValue(/precise, candid specialist/);
 await page.locator("#labs-save-prompt").click();
 await expect(page.locator("#labs-saved-prompts")).toContainText("Ship a safe release");
 await page.locator('[data-labs-tab="workflow"]').click();
 await page.locator("#labs-workflow-name").fill("Return a safe summary");
 await page.locator("#labs-workflow-input").fill("A real workflow input");
 await page.locator("#labs-workflow-action").selectOption("output");
 await page.locator("#labs-save-workflow").click();
 await expect(page.locator("#labs-workflow-list")).toContainText("Return a safe summary");
 await page.locator("#labs-run-workflow").click();
 await expect(page.locator("#labs-workflow-runs")).toContainText("Test completed");
 await page.locator('.side-nav [data-section="automations-section"]').click();
 await expect(page.locator("#automation-list")).toContainText("Return a safe summary");
});

test("Labs playground sends live model and generation controls through the authenticated chat API",async({page})=>{
 const captured=[];await mockAetherApi(page);await mockLiveCatalog(page,captured);await page.goto("/");await openLabs(page);
 await page.locator("#labs-provider").selectOption("aether");
 await expect(page.locator('#labs-model option[value="test-model"]')).toBeAttached();
 await page.locator("#labs-model").selectOption("test-model");
 await page.locator("#labs-prompt").fill("Compare this experiment");
 await page.locator("#labs-system").fill("Be precise and identify uncertainty.");
 await page.locator("#labs-temperature").evaluate(input=>{input.value="0.2";input.dispatchEvent(new Event("input",{bubbles:true}));});
 await page.locator("#labs-max-tokens").selectOption("512");
 await page.locator("#labs-playground-form").evaluate(form=>form.requestSubmit());
 await expect(page.locator("#labs-playground-result")).toHaveText("Real mock Labs response");
 expect(captured).toHaveLength(1);expect(captured[0]).toMatchObject({provider:"aether",model:"test-model",system:"Be precise and identify uncertainty.",temperature:0.2,maxTokens:512});
 await page.locator("#labs-save-experiment").click();
 await expect(page.locator("#labs-experiment-list")).toContainText("Compare this experiment");
});

test("History navigation fetches and renders the authenticated conversation archive",async({page})=>{
 await mockAetherApi(page);await page.goto("/");await page.locator("#workspace-view").waitFor({state:"visible"});
 await page.locator('.side-nav [data-section="history-section"]').click();
 await expect(page.locator("#history-section")).toBeVisible();
 await expect(page.locator("#history-list")).toContainText("Designing a calmer workspace");
 await expect(page.locator("#history-status")).toContainText("1 account conversation");
});

test("Labs rejects an empty playground prompt before sending a chat request",async({page})=>{
 const captured=[];await mockAetherApi(page);await mockLiveCatalog(page,captured);await page.goto("/");await openLabs(page);
 await page.locator("#labs-prompt").fill("   ");await page.locator("#labs-playground-form").evaluate(form=>form.requestSubmit());
 await expect(page.locator("#labs-playground-status")).toContainText("Write a prompt before running");
 expect(captured).toHaveLength(0);
});

test("Labs tabs adapt across desktop, laptop, tablet, Android, and iPhone viewports",async({page})=>{
 test.setTimeout(120000);
 await mockAetherApi(page);
 const viewports=[{name:"desktop",width:1440,height:1000},{name:"laptop",width:1280,height:800},{name:"tablet",width:834,height:1112},{name:"Android",width:390,height:844},{name:"iPhone",width:390,height:844}];
 for(const viewport of viewports){
  await page.setViewportSize(viewport);await page.goto("/");await openLabs(page);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),viewport.name).toBe(true);
  for(const tab of ["prompt","agent","vision","audio","code","knowledge","workflow"]){
   await page.locator(`[data-labs-tab="${tab}"]`).click();await expect(page.locator(`[data-labs-panel="${tab}"]`)).toBeVisible();
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${viewport.name} tabs`).toBe(true);
 }
});

test("Labs ignores in-flight account responses after sign-out cleanup",async({page})=>{
 await mockAetherApi(page);
 let releaseKnowledge,markKnowledgeRequested;const knowledgeGate=new Promise(resolve=>{releaseKnowledge=resolve;}),knowledgeRequested=new Promise(resolve=>{markKnowledgeRequested=resolve;});
 await page.route("**/api/knowledge",async route=>{markKnowledgeRequested();await knowledgeGate;await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({notes:[{id:"private-note",title:"Private account note",content:"Must not return after sign-out"}]})});});
 await page.route("**/api/auth/logout",route=>route.fulfill({status:204,body:""}));
 await page.goto("/");await openLabs(page);await knowledgeRequested;
 await page.locator("#logout").click();await page.locator("#auth-view").waitFor({state:"visible"});releaseKnowledge();
 await page.waitForTimeout(150);await expect(page.locator("#labs-knowledge-list")).toHaveText("");await expect(page.locator("#labs-knowledge-list")).not.toContainText("Private account note");
});

test("Labs media validation and account personalization remain explicit and persistent",async({page})=>{
 await mockAetherApi(page);await page.goto("/");await openLabs(page);
 await page.locator('[data-labs-tab="vision"]').click();
 await page.locator("#labs-vision-files").setInputFiles({name:"notes.txt",mimeType:"text/plain",buffer:Buffer.from("not an image")});
 await expect(page.locator("#labs-vision-status")).toContainText("up to six image files");
 // Settings is available through the existing More menu when the sidebar shortcut is collapsed.
 await page.locator("#sidebar-more-toggle").click();
 await page.locator('#sidebar-more-menu [data-section="settings-section"]').click();
 await expect(page.locator("#settings-section")).toBeVisible();
 await page.locator("#pref-theme").selectOption("light");
 await page.locator("#pref-accent").selectOption("violet");
 await page.locator("#pref-layout").selectOption("compact");
 await page.locator("#personalization-form").evaluate(form=>form.requestSubmit());
 await expect(page.locator("html")).toHaveAttribute("data-theme","light");
 await expect(page.locator("#personalization-status")).toContainText("saved across sessions");
 await page.reload();await page.locator("#workspace-view").waitFor({state:"visible"});
 await page.locator("#sidebar-more-toggle").click();await page.locator('#sidebar-more-menu [data-section="settings-section"]').click();
 await expect(page.locator("#pref-theme")).toHaveValue("light");await expect(page.locator("#pref-accent")).toHaveValue("violet");
});
