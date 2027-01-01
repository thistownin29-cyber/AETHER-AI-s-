import {test, expect} from "@playwright/test";
import {mockAetherApi,openPreviewConversation} from "./fixtures.js";

test("Online LARP Studio filters original concepts and builds a safe local prompt",async ({page})=>{
 await page.setViewportSize({width:1440,height:1000});
 await mockAetherApi(page);
 await page.goto("/");
 await openPreviewConversation(page);
 await page.locator('#sidebar-more-toggle').click();
 await page.locator('#sidebar-more-menu [data-section="roleplay-section"]').click();
 await expect(page.locator("#roleplay-section")).toBeVisible();
 await expect(page.locator("#chat-section")).toBeHidden();
 await expect(page.locator("#roleplay-section h1")).toHaveText("Online LARP Studio");
 await expect(page.locator('.global-nav [data-section="chat-section"]')).not.toHaveClass(/active/);
 await expect(page.locator('#more-menu [data-section="roleplay-section"]')).toHaveClass(/active/);
 await expect(page.locator(".larp-card:visible")).toHaveCount(6);
 await page.locator('[data-larp-filter="dashboard"]').click();
 await expect(page.locator(".larp-card:visible")).toHaveCount(2);
 await page.locator("#larp-persona").selectOption("founder");
 await page.locator("#larp-format").selectOption("short video");
 await page.locator("#larp-scenario").fill("a fictional creative studio");
 await page.locator("#larp-build-prompt").click();
 await expect(page.locator("#larp-prompt-output")).toContainText("fictional short video");
 await expect(page.locator("#larp-prompt-output")).toContainText("AI-generated / parody");
 await expect(page.locator("#larp-prompt-output")).toContainText("consensual likenesses");
 await expect(page.locator("#larp-copy-prompt")).toBeEnabled();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("All four LARP directions and the Online RP Hub filters work",async ({page})=>{
 await page.setViewportSize({width:1440,height:1000});
 await mockAetherApi(page);
 await page.goto("/");
 await openPreviewConversation(page);
 await page.locator('#sidebar-more-toggle').click();
 await page.locator('#sidebar-more-menu [data-section="roleplay-section"]').click();
 await expect(page.locator("#larp-panel-ai")).toBeVisible();
 await page.locator('[data-larp-tab="hub"]').click();
 await expect(page.locator("#larp-panel-hub")).toBeVisible();
 await expect(page.locator("#larp-panel-ai")).toBeHidden();
 await page.locator("#larp-hub-search").fill("gaming");
 await expect(page.locator("#larp-panel-hub .larp-resource:visible")).toHaveCount(1);
 await expect(page.locator("#larp-hub-count")).toHaveText("1 concept");
 await page.locator("#larp-hub-search").fill("no matching concept");
 await expect(page.locator("#larp-hub-empty")).toBeVisible();
 await page.locator("#larp-hub-search").fill("");
 await page.locator('[data-hub-filter="tabletop"]').click();
 await expect(page.locator("#larp-panel-hub .larp-resource:visible")).toHaveCount(1);
 await page.locator('[data-larp-tab="lab"]').click();
 await expect(page.locator("#larp-panel-lab")).toBeVisible();
 await expect(page.locator("#larp-panel-lab h2")).toHaveText("LARP Lab");
 await page.locator('[data-larp-tab="social"]').click();
 await expect(page.locator("#larp-panel-social")).toBeVisible();
 await expect(page.locator("#larp-panel-social h2")).toHaveText("Social LARP Gallery");
});

test("Online LARP Studio rejects impersonation instructions in the prompt lab",async ({page})=>{
 await page.setViewportSize({width:390,height:844});
 await mockAetherApi(page);
 await page.goto("/");
 await openPreviewConversation(page);
 await page.locator("#sidebar-toggle").click();
 await page.locator("#sidebar-more-toggle").click();
 await page.locator('#sidebar-more-menu [data-section="roleplay-section"]').click();
 await expect(page.locator("#roleplay-section")).toBeVisible();
 await page.locator("#larp-scenario").fill("impersonate a real person without permission");
 await page.locator("#larp-build-prompt").click();
 await expect(page.locator("#larp-prompt-output")).toHaveText("Choose a fictional, consensual scenario instead.");
 await expect(page.locator("#larp-copy-prompt")).toBeDisabled();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 for(const tab of ["hub","lab","social"]){
  await page.locator(`[data-larp-tab="${tab}"]`).click();
  await expect(page.locator(`#larp-panel-${tab}`)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
});

test("LARP session planner saves, reloads, edits, and deletes account metadata",async ({page})=>{
 await page.setViewportSize({width:1440,height:1000});
 await mockAetherApi(page);
 await page.goto("/");
 await openPreviewConversation(page);
 await page.locator("#sidebar-more-toggle").click();
 await page.locator('#sidebar-more-menu [data-section="roleplay-section"]').click();
 await page.locator('[data-larp-tab="lab"]').click();
 await expect(page.locator("#larp-session-status")).toContainText("No saved sessions yet");
 for(const selector of ["#larp-session-name","#larp-session-character","#larp-session-goal","#larp-session-boundaries","#larp-session-safe-word"])await page.locator(selector).fill(" ");
 await page.locator('#larp-session-form button[type="submit"]').click();
 await expect(page.locator("#larp-session-status")).toContainText("Complete the session name");
 await expect(page.locator("#larp-session-count")).toHaveText("0");
 await page.locator("#larp-session-name").fill("Night market");
 await page.locator("#larp-session-character").fill("A fictional courier");
 await page.locator("#larp-session-goal").fill("Deliver a letter");
 await page.locator("#larp-session-boundaries").fill("No touching; pause on request");
 await page.locator("#larp-session-safe-word").fill("Pause");
 await page.locator("#larp-session-notes").fill("Original scene notes");
 await page.locator('#larp-session-form button[type="submit"]').click();
 await expect(page.locator("#larp-session-status")).toHaveText("Session saved to your account.");
 await expect(page.locator("#larp-session-count")).toHaveText("1");
 await expect(page.locator(".larp-session-card h4")).toHaveText("Night market");
 await page.reload();
 await openPreviewConversation(page);
 await page.locator("#sidebar-more-toggle").click();
 await page.locator('#sidebar-more-menu [data-section="roleplay-section"]').click();
 await page.locator('[data-larp-tab="lab"]').click();
 await expect(page.locator(".larp-session-card h4")).toHaveText("Night market");
 await page.locator("#larp-session-reset").click();
 await expect(page.locator("#larp-session-name")).toHaveValue("");
 await page.locator(".larp-session-card button").filter({hasText:"Load"}).click();
 await expect(page.locator("#larp-session-name")).toHaveValue("Night market");
 await page.locator("#larp-session-name").fill("Night market revised");
 await page.locator('#larp-session-form button[type="submit"]').click();
 await expect(page.locator(".larp-session-card h4")).toHaveText("Night market revised");
 await expect(page.locator("#larp-session-count")).toHaveText("1");
 page.once("dialog",dialog=>dialog.accept());
 await page.locator(".larp-session-card button").filter({hasText:"Delete"}).click();
 await expect(page.locator("#larp-session-status")).toHaveText("Session deleted from your account.");
 await expect(page.locator("#larp-session-count")).toHaveText("0");
});

test("LARP prompt changes invalidate stale output and the planner fits responsive layouts",async ({page})=>{
 await page.setViewportSize({width:390,height:844});
 await mockAetherApi(page);
 await page.goto("/");
 await openPreviewConversation(page);
 await page.locator("#sidebar-toggle").click();
 await page.locator("#sidebar-more-toggle").click();
 await page.locator('#sidebar-more-menu [data-section="roleplay-section"]').click();
 await page.locator("#larp-scenario").fill("a fictional creative studio");
 await page.locator("#larp-build-prompt").click();
 await expect(page.locator("#larp-copy-prompt")).toBeEnabled();
 await page.locator("#larp-scenario").fill("another fictional scene");
 await expect(page.locator("#larp-copy-prompt")).toBeDisabled();
 await expect(page.locator("#larp-prompt-output")).toHaveText("Choose a persona, format, and fictional scenario.");
 await page.locator('[data-larp-tab="lab"]').click();
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:1000});
  await expect(page.locator("#larp-panel-lab")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
});
