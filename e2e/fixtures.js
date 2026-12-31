export const previewConversation = {
  id: "design-preview",
  title: "Designing a calmer workspace",
  messages: [
    {role: "user", content: "Help me shape a focused, thoughtful AI workspace."},
    {role: "assistant", content: "A calmer interface starts with clarity: fewer competing accents, stronger hierarchy, and room for your ideas. I’ll keep the experience private, intentional, and easy to navigate."}
  ]
};

const previewPreferences = {
  assistantName: "AETHER",
  personality: "friendly",
  customPersonality: "",
  voiceProvider: "none",
  voiceId: "",
  language: "en",
  locale: "en-US",
  speakingRate: 1,
  tone: "warm",
  timezone: "UTC",
  briefingEnabled: false,
  briefingTime: "08:00",
  briefingDays: [1, 2, 3, 4, 5],
  quietHoursEnabled: true,
  quietStart: "21:00",
  quietEnd: "08:00",
  maxCallsPerDay: 1,
  maxCallsPerWeek: 3,
  categories: ["reminders"]
};

function fulfillJson(route, body, status = 200) {
  return route.fulfill({status, contentType: "application/json", body: JSON.stringify(body)});
}

/** Deterministic browser fixtures; no real account, database, or provider is used. */
export async function mockAetherApi(page, {withConversation = true, providers = [], displayTitle = "Founder"} = {}) {
  let currentDisplayTitle = displayTitle;
  let labsState = {};
  const previewUser = () => ({id: "design-preview", email: "design@example.com", role: "user", displayTitle: currentDisplayTitle, emailVerified: false});
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/refresh") return fulfillJson(route, {accessToken: "playwright-preview"});
    if (path === "/api/auth/me") return fulfillJson(route, {user: previewUser()});
    if (path === "/api/auth/profile" && route.request().method() === "PUT") {
      const body = route.request().postDataJSON();
      if (typeof body?.displayTitle !== "string" || !body.displayTitle.trim()) return fulfillJson(route, {error: "Personal title is required."}, 400);
      currentDisplayTitle = body.displayTitle.trim();
      return fulfillJson(route, {user: previewUser()});
    }
    if (path === "/api/providers") return fulfillJson(route, {providers});
    if (path === "/api/providers/models") return fulfillJson(route, {provider: new URL(route.request().url()).searchParams.get("provider"), models: []});
    if (path === "/api/labs/state" && route.request().method() === "GET") return fulfillJson(route, {state: labsState, updatedAt: null, source: "account"});
    if (path === "/api/labs/state" && route.request().method() === "PUT") { labsState = route.request().postDataJSON()?.state || {}; return fulfillJson(route, {state: labsState, updatedAt: new Date().toISOString(), source: "account"}); }
    if (path === "/api/labs/collection" && route.request().method() === "PUT") { const body = route.request().postDataJSON(); labsState = {...labsState, [body?.collection]: body?.items || []}; return fulfillJson(route, {state: labsState, updatedAt: new Date().toISOString(), source: "account"}); }
    if (path === "/api/labs/preferences" && route.request().method() === "PUT") { labsState = {...labsState, preferences: route.request().postDataJSON()?.preferences || {}}; return fulfillJson(route, {state: labsState, updatedAt: new Date().toISOString(), source: "account"}); }
    if (path === "/api/canva/status") return fulfillJson(route, {canva: {configured: false, encryptionConfigured: false, redirectUri: "http://127.0.0.1:3000/api/canva/callback", connected: false, contextEnabled: false, reason: "not_configured", requestedScopes: ["design:meta:read", "design:content:read"], scopes: [], capabilities: {designMetadata: false, pageMetadata: false, rawTextExtraction: false}, hostConnector: {availableToServer: false}}});
    if (path === "/api/canva/designs") return fulfillJson(route, {designs: [], source: "Canva Connect API"});
    if (path.startsWith("/api/canva/designs/") && path.endsWith("/pages")) return fulfillJson(route, {designId: "preview-design", pages: [], source: "Canva Connect API preview metadata"});
    if (path === "/api/canva/context" && route.request().method() === "PUT") return fulfillJson(route, {canva: {contextEnabled: route.request().postDataJSON()?.enabled === true}});
    if (path === "/api/canva" && route.request().method() === "DELETE") return route.fulfill({status: 204, body: ""});
    if (path === "/api/conversations") return fulfillJson(route, {conversations: withConversation ? [{id: previewConversation.id, title: previewConversation.title}] : []});
    if (path === `/api/conversations/${previewConversation.id}`) return fulfillJson(route, {conversation: {id: previewConversation.id, title: previewConversation.title}, messages: previewConversation.messages});
    if (path === "/api/usage") return fulfillJson(route, {used: 0, inFlight: 0, dailyLimit: null, costLimitUsd: null, hardLimit: true, softLimitPercent: 80, estimatedCostUsd: 0, unlimited: true, events: []});
    if (path === "/api/jarvis/preferences") return fulfillJson(route, {preferences: previewPreferences});
    if (path === "/api/jarvis/consents") return fulfillJson(route, {channels: []});
    if (path === "/api/jarvis/deliveries") return fulfillJson(route, {deliveries: []});
    if (path === "/api/ceo/claim-status") return fulfillJson(route, {claimEligible: false});
    if (path === "/api/research/status") return fulfillJson(route, {providers: []});
    if (path === "/api/knowledge") return fulfillJson(route, {notes: []});
    if (path === "/api/knowledge/preferences") return fulfillJson(route, {enabled: false});
    if (path === "/api/aether/status") return fulfillJson(route, {configured: false, reachable: false, profiles: {}});
    if (path === "/api/sports/status") return fulfillJson(route, {configured: false});
    if (path === "/api/sports/leagues") return fulfillJson(route, {sports: []});
    if (path === "/api/finance/sec/status") return fulfillJson(route, {configured: false});
    if (path === "/api/finance/market/status") return fulfillJson(route, {configured: false});
    return fulfillJson(route, {error: `No preview fixture for ${path}`}, 503);
  });
}

/** Keep the signed-out render quiet even though auxiliary modules probe on load. */
export async function mockSignedOutApi(page) {
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/refresh") return fulfillJson(route, {error: "No active session"}, 401);
    return fulfillJson(route, {error: "Preview API unavailable"}, 503);
  });
}

export async function openPreviewConversation(page, {withConversation = true} = {}) {
  await page.locator("#workspace-view").waitFor({state: "visible"});
  if (!withConversation) {
    await page.locator("#chat-messages .empty-chat").waitFor({state: "visible"});
    return;
  }
  const conversation = page.locator(".conversation-open").first();
  await conversation.waitFor({state: "attached"});
  const mobile = await page.evaluate(() => matchMedia("(max-width: 850px)").matches);
  if (mobile && !(await conversation.isVisible())) {
    await page.locator("#sidebar-toggle").click();
    await conversation.waitFor({state: "visible"});
  }
  await conversation.click();
  await page.locator("#chat-messages .chat-message.assistant").waitFor({state: "visible"});
  if (mobile) {
    await page.locator("#sidebar-close").click();
    await page.locator("#chat-sidebar").waitFor({state: "hidden"});
  }
}
