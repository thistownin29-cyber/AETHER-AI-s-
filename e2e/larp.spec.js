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
