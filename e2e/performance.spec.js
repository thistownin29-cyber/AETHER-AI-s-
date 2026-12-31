import {test, expect} from "@playwright/test";
import {mockAetherApi} from "./fixtures.js";

async function openMoreSection(page, id) {
  await page.locator("#sidebar-more-toggle").click();
  await page.locator(`#sidebar-more-menu [data-section="${id}"]`).click();
}

test("hidden tools initialize only when their section is opened", async ({page}) => {
  const deferredPaths = new Set([
    "/api/knowledge", "/api/knowledge/preferences", "/api/aether/status",
    "/api/sports/status", "/api/finance/sec/status", "/api/finance/market/status"
  ]);
  const requests = [];
  await mockAetherApi(page);
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (deferredPaths.has(path)) requests.push(path);
    return route.fallback();
  });
  await page.goto("/");
  await page.locator("#workspace-view").waitFor({state: "visible"});
  await page.waitForTimeout(250);
  expect(requests).toEqual([]);
  await expect(page.locator("#tools-directory-list .tools-directory-item")).toHaveCount(0);
  await expect(page.locator("#code-file-list .coding-file")).toHaveCount(0);

  await openMoreSection(page, "tools-directory-section");
  await expect(page.locator("#tools-directory-list .tools-directory-item")).toHaveCount(30);
  await openMoreSection(page, "intelligence-section");
  await expect(page.locator("#vault-status")).toHaveText("Cloud vault synced. Your notes are saved to your account.");
  await openMoreSection(page, "sports-section");
  await expect(page.locator("#sports-status")).toContainText("Sports connector");
  await page.locator('.tactical-dock [data-tactical-target="trading-section"]').click();
  await expect(page.locator("#sec-company-status")).toContainText("SEC");
  await expect(page.locator("#market-live-status")).toContainText("Finnhub");
  expect(requests).toEqual(expect.arrayContaining([
    "/api/knowledge", "/api/knowledge/preferences", "/api/aether/status",
    "/api/sports/status", "/api/finance/sec/status", "/api/finance/market/status"
  ]));
});

test("command palette navigates by keyboard and preserves the chat draft", async ({page}) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await mockAetherApi(page);
  await page.goto("/");
  await page.locator("#workspace-view").waitFor({state: "visible"});
  await page.locator("#chat-input").fill("Keep this draft through quick navigation");
  await page.keyboard.press("Control+k");
  await expect(page.locator(".command-palette")).toBeVisible();
  await page.locator(".command-palette-input").fill("coding");
  await page.keyboard.press("Enter");
  await expect(page.locator("#coding-section")).toBeVisible();
  await expect(page.locator("#chat-input")).toHaveValue("Keep this draft through quick navigation");

  await page.locator("#sidebar-more-toggle").click();
  await page.locator("#sidebar-more-menu [data-command-palette-open]").click();
  await expect(page.locator(".command-palette")).toBeVisible();
  await page.locator(".command-palette-input").fill("settings");
  await page.keyboard.press("Enter");
  await expect(page.locator("#settings-section")).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.locator(".command-palette")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".command-palette")).toBeHidden();
  expect(errors).toEqual([]);
});

test("low-power mode reduces canvas work and can be restored", async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("aether:performance-mode", "on"));
  await mockAetherApi(page);
  await page.goto("/");
  await page.locator("#workspace-view").waitFor({state: "visible"});
  await expect(page.locator("html")).toHaveClass(/aether-performance-mode/);
  expect(await page.evaluate(() => window.AetherPerformance.snapshot().lowPower)).toBe(true);
  await page.locator('.side-nav [data-section="dashboard-section"]').click();
  await expect(page.locator("#galaxy-canvas")).toHaveAttribute("data-node-count", "220");
  await expect(page.locator("#dashboard-section .page-card").first()).toHaveCSS("backdrop-filter", "none");

  await page.locator("#sidebar-more-toggle").click();
  await page.locator('#sidebar-more-menu [data-section="settings-section"]').click();
  await page.locator("#pref-performance").uncheck();
  await page.locator("#settings-save").click();
  await expect(page.locator("html")).not.toHaveClass(/aether-performance-mode/);
  await page.locator('.side-nav [data-section="dashboard-section"]').click();
  await expect(page.locator("#galaxy-canvas")).toHaveAttribute("data-node-count", "900");
});
