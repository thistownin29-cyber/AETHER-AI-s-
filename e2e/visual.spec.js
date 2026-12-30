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
  await expect(page).toHaveScreenshot(name, {fullPage: true, animations: "disabled", maxDiffPixels: 100, threshold: 0.01});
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

test("showcase tablet layout does not overflow", async ({page}) => {
  await page.setViewportSize({width: 834, height: 1112});
  await page.goto("/showcase.html");
  await expect(page.locator("#showcase-title")).toBeVisible();
  await expectNoOverflow(page);
});

test("signed-out landing does not probe account-scoped APIs", async ({page}) => {
  const protectedRequests = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (["/api/knowledge/preferences", "/api/sports/status"].includes(path)) protectedRequests.push(path);
  });
  await mockSignedOutApi(page);
  await page.goto("/");
  await expect(page.locator("#auth-view")).toBeVisible();
  await page.waitForTimeout(250);
  expect(protectedRequests).toEqual([]);
});

test("usage soft threshold warning is visible", async ({page}) => {
  await mockAetherApi(page);
  await page.route("**/api/usage", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({used: 8, inFlight: 0, dailyLimit: 10, costLimitUsd: null, hardLimit: false, softLimitPercent: 50, estimatedCostUsd: 0, softLimitReached: true, events: []})
  }));
  await page.goto("/");
  await expect(page.locator("#usage-label")).toContainText("8 / 10 requests today");
  await expect(page.locator("#usage-label")).toContainText("soft budget threshold reached");
});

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
  await expect(page.locator("#chat-section")).toBeHidden();
  await expect(page.locator("#chat-sidebar")).toBeHidden();
  const incorrectlyVisible = await page.locator(".section-view.hidden").evaluateAll(sections =>
    sections.filter(section => getComputedStyle(section).display !== "none").map(section => section.id)
  );
  expect(incorrectlyVisible).toEqual([]);
  const header = await page.locator(".workspace-head").boundingBox();
  const dashboard = await page.locator("#dashboard-section").boundingBox();
  expect(Math.abs(dashboard.y - (header.y + header.height))).toBeLessThan(1);
  expectNoOverflow(page);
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
  const idempotencyKeys = [];
  await page.route("**/api/chat", async route => {
    idempotencyKeys.push(route.request().headers()["idempotency-key"]);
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
  expect(idempotencyKeys).toHaveLength(2);
  expect(idempotencyKeys[0]).toBeTruthy();
  expect(idempotencyKeys[1]).toBe(idempotencyKeys[0]);
  await expect(page.locator("#retry-chat")).toBeHidden();
  await expect(page.locator("#chat-input")).toBeEnabled();
  await expect(page.locator("#chat-input")).toHaveValue("");
});

test("billing recovery retries the saved draft through AETHER Core", async ({page}) => {
  await page.setViewportSize(viewports.desktop);
  const recoveryProviders = [
    {id: "aether", label: "AETHER Core", defaultModel: "local-model", isNative: true, connected: true, configured: true, reachable: true, setupRequired: false, hasKey: false},
    {id: "openai", label: "OpenAI", defaultModel: "gpt-test", isNative: false, connected: true, configured: true, hasKey: true, consented: true}
  ];
  await mockAetherApi(page, {withConversation: false, providers: recoveryProviders});
  await page.route("**/api/providers/models**", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({models: [{id: "gpt-test", name: "Test OpenAI model"}]})
    });
  });
  const chatRequests = [];
  await page.route("**/api/chat", async route => {
    const body = JSON.parse(route.request().postData() || "{}");
    chatRequests.push(body);
    if (chatRequests.length === 1 || body.provider !== "auto") {
      await route.fulfill({
        status: 402,
        contentType: "application/json",
        body: JSON.stringify({
          error: "OpenAI reports that its API credit balance or billing limit is exhausted.",
          code: "PROVIDER_BILLING_EXHAUSTED"
        })
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        conversationId: previewConversation.id,
        reply: "Recovered through AETHER Core.",
        provider: "aether",
        model: "local-model"
      })
    });
  });
  await page.goto("/");
  await openPreviewConversation(page, {withConversation: false});
  await page.locator("#model-sheet-toggle").click();
  await page.locator("#provider-select").selectOption("openai");
  await page.locator("#model-id").fill("gpt-test");
  await page.locator("#model-sheet-close").click();
  const message = "Keep this billing-failed draft safe.";
  await page.locator("#chat-input").fill(message);
  await page.locator("#send-chat").click();
  await expect(page.locator("#chat-status")).toContainText("billing limit");
  await expect(page.locator("#chat-setup-link")).toBeVisible();
  await expect(page.locator("#chat-setup-link")).toHaveText("Configure AETHER Core · Auto ↗");
  await expect(page.locator("#chat-input")).toHaveValue(message);
  await page.locator("#chat-setup-link").click();
  await expect(page.locator("#intelligence-section")).toBeVisible();
  await expect(page.locator("#provider-select")).toHaveValue("auto");
  await expect(page.locator("#aether-core-setup")).toHaveAttribute("open", "");
  await expect(page.locator("#aether-core-setup summary")).toBeFocused();
  const savedDraft = await page.evaluate(() => JSON.parse(localStorage.getItem("aether:design-preview:chat-draft")));
  expect(savedDraft.provider).toBe("auto");
  expect(savedDraft.model).toBeUndefined();
  await page.locator('.side-nav [data-section="chat-section"]').click();
  await expect(page.locator("#retry-chat")).toBeVisible();
  await expect(page.locator("#chat-input")).toHaveValue(message);
  await page.locator("#retry-chat").click();
  await expect(page.locator("#chat-messages .chat-message.assistant").last()).toContainText("Recovered through AETHER Core.");
  expect(chatRequests).toHaveLength(2);
  expect(chatRequests[0].provider).toBe("openai");
  expect(chatRequests[0].model).toBe("gpt-test");
  expect(chatRequests[1].provider).toBe("auto");
  expect(chatRequests[1].model).toBeUndefined();
  await expect(page.locator("#retry-chat")).toBeHidden();
});

test("sending during a history load preserves earlier messages", async ({page}) => {
  await page.setViewportSize(viewports.desktop);
  await mockAetherApi(page);
  let releaseHistory;
  let markHistoryRequested;
  const historyRequested = new Promise(resolve => { markHistoryRequested = resolve; });
  const historyGate = new Promise(resolve => { releaseHistory = resolve; });
  await page.route("**/api/conversations/design-preview", async route => {
    markHistoryRequested();
    await historyGate;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        conversation: {id: previewConversation.id, title: previewConversation.title},
        messages: previewConversation.messages
      })
    });
  });
  await page.route("**/api/chat", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        conversationId: previewConversation.id,
        reply: "Response after loading",
        provider: "AETHER",
        model: "preview"
      })
    });
  });
  await page.goto("/");
  await page.locator("#workspace-view").waitFor({state: "visible"});
  const conversation = page.locator(".conversation-open").first();
  await conversation.waitFor({state: "attached"});
  await conversation.click();
  await historyRequested;
  await page.locator("#chat-input").fill("Send while history is loading");
  await page.locator("#send-chat").click();
  releaseHistory();

  await expect(page.locator("#chat-messages .chat-message.assistant").first()).toContainText("calmer interface");
  await expect(page.locator("#chat-messages .chat-message.assistant").last()).toContainText("Response after loading");
  await expect(page.locator("#chat-messages .chat-message.user").last()).toContainText("Send while history is loading");
  await expect(page.locator("#chat-messages .chat-message")).toHaveCount(4);
});

test("a late failure event cannot restore a completed draft", async ({page}) => {
  await page.setViewportSize(viewports.desktop);
  await mockAetherApi(page, {withConversation: false});
  await page.route("**/api/chat", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        conversationId: previewConversation.id,
        reply: "Completed response",
        provider: "AETHER",
        model: "preview"
      })
    });
  });
  await page.goto("/");
  await openPreviewConversation(page, {withConversation: false});
  await page.evaluate(() => {
    window.__previewDraftIds = [];
    window.addEventListener("aether:chat-submitted", event => window.__previewDraftIds.push(event.detail.draftId));
  });
  await page.locator("#chat-input").fill("Complete this request");
  await page.locator("#send-chat").click();
  await expect(page.locator("#chat-messages .chat-message.assistant").last()).toContainText("Completed response");
  await expect(page.locator("#chat-status")).toHaveText("Response received.");
  const draftId = await page.evaluate(() => window.__previewDraftIds.at(-1));
  expect(draftId).toBeTruthy();

  await page.evaluate(id => {
    const state = window.aetherChatState();
    window.dispatchEvent(new CustomEvent("aether:chat-failed", {
      detail: {...state, message: "Late failure", draftId: id}
    }));
  }, draftId);
  await expect(page.locator("#retry-chat")).toBeHidden();
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.endsWith(":chat-draft")))).toEqual([]);
});

test("a background reply refreshes the conversation sidebar", async ({page}) => {
  await page.setViewportSize(viewports.desktop);
  await mockAetherApi(page, {withConversation: false});
  let conversations = [];
  await page.route("**/api/conversations", async route => {
    await route.fulfill({status: 200, contentType: "application/json", body: JSON.stringify({conversations})});
  });
  let releaseChat;
  let markChatRequested;
  const chatRequested = new Promise(resolve => { markChatRequested = resolve; });
  const chatGate = new Promise(resolve => { releaseChat = resolve; });
  await page.route("**/api/chat", async route => {
    markChatRequested();
    await chatGate;
    conversations = [{id: previewConversation.id, title: "Background conversation"}];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        conversationId: previewConversation.id,
        reply: "Background response",
        provider: "AETHER",
        model: "preview"
      })
    });
  });
  await page.goto("/");
  await openPreviewConversation(page, {withConversation: false});
  await page.locator("#chat-input").fill("Background reply");
  await page.locator("#send-chat").click();
  await chatRequested;
  await page.locator("#new-chat").click();
  releaseChat();

  await expect(page.locator("#conversation-list .conversation-open")).toHaveText("Background conversation");
});
