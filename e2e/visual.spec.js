import {test, expect} from "@playwright/test";
import {mockAetherApi, mockSignedOutApi, openPreviewConversation, previewConversation} from "./fixtures.js";

const viewports = {
  desktop: {width: 1440, height: 1000},
  mobile: {width: 390, height: 844}
};

async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
}

async function expectNoOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function screenshot(page, name) {
  await settle(page);
  await expect(page).toHaveScreenshot(name, {fullPage: true, animations: "disabled", maxDiffPixels: 100});
}

for (const [name, viewport] of Object.entries(viewports)) {
  test(`@visual sign-in keeps its editorial layout on ${name}`, async ({page}) => {
    await page.setViewportSize(viewport);
    await mockSignedOutApi(page);
    await page.goto("/");
    await expect(page.locator("#auth-view")).toBeVisible();
    await expect(page.locator(".showcase-link")).toBeVisible();
    await expect(page.locator("#auth-message")).toHaveText("");
    await expectNoOverflow(page);
    await screenshot(page, `auth-${name}.png`);
  });

  test(`@visual showcase presents the complete design system on ${name}`, async ({page}) => {
    await page.setViewportSize(viewport);
    await page.goto("/showcase.html");
    await expect(page.locator("#showcase-title")).toBeVisible();
    await expect(page.locator("#principles")).toBeVisible();
    await expect(page.locator("#foundation")).toBeVisible();
    await expect(page.locator("#components")).toBeVisible();
    await expectNoOverflow(page);
    await screenshot(page, `showcase-${name}.png`);
  });
}

test("@visual desktop workspace keeps one clean shell and readable conversation", async ({page}) => {
  await page.setViewportSize(viewports.desktop);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await mockAetherApi(page);
  await page.goto("/");
  await openPreviewConversation(page);
  await expect(page.locator("#chat-sidebar")).toBeVisible();
  await expect(page.locator("#chat-messages .chat-message.assistant")).toContainText("calmer interface");
  const main = await page.locator(".workspace-main").boundingBox();
  expect(main.x).toBeGreaterThanOrEqual(264);
  await expectNoOverflow(page);
  await screenshot(page, "workspace-desktop.png");
  expect(errors).toEqual([]);
});

test("@visual mobile chat and drawer remain usable without overflow", async ({page}) => {
  await page.setViewportSize(viewports.mobile);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await mockAetherApi(page);
  await page.goto("/");
  await openPreviewConversation(page);
  await expect(page.locator("#chat-sidebar")).toBeHidden();
  await expect(page.locator("#chat-messages .chat-message.assistant")).toBeVisible();
  await expectNoOverflow(page);
  await screenshot(page, "workspace-mobile.png");

  await page.locator("#sidebar-toggle").click();
  await expect(page.locator("#chat-sidebar")).toBeVisible();
  await page.waitForTimeout(300);
  const drawer = await page.locator("#chat-sidebar").boundingBox();
  expect(drawer.x).toBe(0);
  await screenshot(page, "workspace-mobile-drawer.png");
  await page.locator('.side-nav [data-section="dashboard-section"]').click();
  await expect(page.locator("#dashboard-section")).toBeVisible();
  await expect(page.locator("#chat-sidebar")).toBeHidden();
  expect(errors).toEqual([]);
});

test("workspace controls still open model tools, navigate, and preserve the composer", async ({page}) => {
  await page.setViewportSize(viewports.desktop);
  await mockAetherApi(page);
  await page.goto("/");
  await page.locator("#workspace-view").waitFor({state: "visible"});

  await page.locator("#model-sheet-toggle").click();
  await expect(page.locator("body")).toHaveClass(/model-sheet-open/);
  await expect(page.locator("#chat-section .ai-module")).toBeVisible();
  await page.locator("#model-sheet-close").click();
  await expect(page.locator("#chat-section .ai-module")).toBeHidden();

  await page.locator('.side-nav [data-section="dashboard-section"]').click();
  await expect(page.locator("#dashboard-section")).toBeVisible();
  await expect(page.locator("#chat-section")).toBeHidden();
  await page.locator('.side-nav [data-section="chat-section"]').click();
  await expect(page.locator("#chat-section")).toBeVisible();

  await page.locator("#chat-input").fill("A visual smoke-test message");
  await expect(page.locator("#send-chat")).toBeEnabled();
  await page.locator("#new-chat").click();
  await expect(page.locator("#chat-input")).toHaveValue("");
  await expectNoOverflow(page);
});

test("a failed response restores its draft and a retry renders the answer", async ({page}) => {
  await page.setViewportSize(viewports.desktop);
  await mockAetherApi(page, {withConversation: false});
  let failChat = true;
  await page.route("**/api/chat", async route => {
    if (failChat) {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({error: "Preview generation unavailable", code: "PREVIEW_UNAVAILABLE"})
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        conversationId: previewConversation.id,
        reply: "The retried browser response is ready.",
        provider: "AETHER",
        model: "preview"
      })
    });
  });
  await page.goto("/");
  await openPreviewConversation(page, {withConversation: false});

  const message = "Keep this draft when the preview fails.";
  await page.locator("#chat-input").fill(message);
  await page.locator("#send-chat").click();
  await expect(page.locator("#retry-chat")).toBeVisible();
  await expect(page.locator("#chat-input")).toHaveValue(message);
  await expect(page.locator("#chat-status")).toContainText("Draft saved in this browser");

  failChat = false;
  await page.locator("#retry-chat").click();
  await expect(page.locator("#chat-messages .chat-message.assistant").last()).toContainText("The retried browser response is ready.");
  await expect(page.locator("#chat-status")).toHaveText("Response received.");
  await expect(page.locator("#retry-chat")).toBeHidden();
  await expect(page.locator("#chat-input")).toBeEnabled();
  await expect(page.locator("#chat-input")).toHaveValue("");
});
