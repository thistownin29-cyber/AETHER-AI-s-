import {test, expect} from "@playwright/test";
import {mockAetherApi, openPreviewConversation} from "./fixtures.js";

test("tactical shortcuts use real navigation and never overwrite a draft", async ({page}) => {
  await page.setViewportSize({width: 1440, height: 1000});
  await mockAetherApi(page);
  await page.goto("/");
  await page.locator("#workspace-view").waitFor({state: "visible"});
  await expect(page.locator(".tactical-dock")).toBeVisible();
  await expect(page.locator("#tactical-orb")).toBeVisible();
  const composer = await page.locator(".composer-wrap").boundingBox();
  const panel = await page.locator("#chat-section .chat-panel").boundingBox();
  expect(Math.abs((composer.x + composer.width / 2) - (panel.x + panel.width / 2))).toBeLessThan(1);

  const input = page.locator("#chat-input");
  await input.fill("Keep this draft safe");
  await page.locator(".node-1").click();
  await expect(input).toHaveValue("Keep this draft safe");
  await input.fill("");
  await page.locator(".node-1").click();
  await expect(input).toHaveValue("Route this task through Unified Intelligence");

  await page.locator('.tactical-dock [data-tactical-target="trading-section"]').click();
  await expect(page.locator("#trading-section")).toBeVisible();
  await expect(page.locator("#chat-section")).toBeHidden();
  await page.locator('.tactical-dock [data-tactical-target="connections-section"]').click();
  await expect(page.locator("#connections-section")).toBeVisible();
});

test("tactical dock reserves composer space and hides orbit controls on mobile", async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await mockAetherApi(page);
  await page.goto("/");
  await openPreviewConversation(page, {withConversation: false});
  await expect(page.locator(".tactical-dock")).toBeVisible();
  await expect(page.locator(".node-1")).toBeHidden();
  await expect(page.locator(".tactical-card")).toBeHidden();

  const dock = await page.locator(".tactical-dock").boundingBox();
  const composer = await page.locator(".composer-wrap").boundingBox();
  expect(dock.y).toBeGreaterThanOrEqual(composer.y + composer.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.locator('.tactical-dock [data-tactical-target="trading-section"]').click();
  await expect(page.locator("#trading-section")).toBeVisible();
  await expect(page.locator("#chat-section")).toBeHidden();
});
