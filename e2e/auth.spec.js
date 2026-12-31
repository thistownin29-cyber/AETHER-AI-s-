import {test,expect} from "@playwright/test";
import {mockAetherApi, mockSignedOutApi} from "./fixtures.js";

const viewports={
  desktop:{width:1440,height:1000},
  tablet:{width:834,height:1112},
  mobile:{width:390,height:844}
};

function deferred() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return {promise, release};
}

async function waitForPath(page, path, method = "POST") {
  return page.waitForResponse(response =>
    new URL(response.url()).pathname === path && response.request().method() === method
  );
}

async function settleResponse(page) {
  // Let the response promise continuation run before asserting the final UI.
  await page.waitForTimeout(75);
}

async function selectTab(page, tab) {
  if (tab === "login") await page.locator("#register-tab").click();
  await page.locator(`#${tab}-tab`).click();
}

for (const tab of ["register", "login"]) {
  test(`stale failed session restoration preserves the ${tab} tab`, async({page}) => {
    await mockSignedOutApi(page);
    const refresh = deferred();
    await page.route("**/api/auth/refresh", async route => {
      await refresh.promise;
      await route.fulfill({status: 401, contentType: "application/json", body: JSON.stringify({error: "No active session"})});
    });
    const requested = page.waitForRequest(request => new URL(request.url()).pathname === "/api/auth/refresh");
    await page.goto("/", {waitUntil: "domcontentloaded"});
    await requested;
    await selectTab(page, tab);
    const response = waitForPath(page, "/api/auth/refresh");
    refresh.release();
    await response;
    await settleResponse(page);
    await expect(page.locator(`#${tab}-tab`)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#auth-view")).toBeVisible();
    await expect(page.locator("#workspace-view")).toBeHidden();
  });

  test(`stale successful session restoration preserves the ${tab} tab`, async({page}) => {
    await mockAetherApi(page, {withConversation: false});
    const refresh = deferred();
    const profile = deferred();
    await page.route("**/api/auth/refresh", async route => {
      await refresh.promise;
      await route.fulfill({status: 200, contentType: "application/json", body: JSON.stringify({accessToken: "stale-restoration-token"})});
    });
    await page.route("**/api/auth/me", async route => {
      await profile.promise;
      await route.fulfill({status: 200, contentType: "application/json", body: JSON.stringify({user: {id: "stale-user", email: "stale@example.com", role: "user", displayTitle: "Stale", emailVerified: false}})});
    });
    const requested = page.waitForRequest(request => new URL(request.url()).pathname === "/api/auth/refresh");
    await page.goto("/", {waitUntil: "domcontentloaded"});
    await requested;
    const profileRequested = page.waitForRequest(request => new URL(request.url()).pathname === "/api/auth/me");
    refresh.release();
    await profileRequested;
    await selectTab(page, tab);
    const response = waitForPath(page, "/api/auth/me", "GET");
    profile.release();
    await response;
    await settleResponse(page);
    await expect(page.locator(`#${tab}-tab`)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#auth-view")).toBeVisible();
    await expect(page.locator("#workspace-view")).toBeHidden();
  });
}

test("a delayed registration response cannot override a newer login tab choice", async({page}) => {
  await mockSignedOutApi(page);
  const initialRefresh = waitForPath(page, "/api/auth/refresh");
  await page.goto("/", {waitUntil: "domcontentloaded"});
  await initialRefresh;
  await settleResponse(page);
  await page.locator("#register-tab").click();
  await page.locator("#email").fill("race@example.com");
  await page.locator("#password").fill("Race-password-123!");
  const registration = deferred();
  await page.route("**/api/auth/register", async route => {
    await registration.promise;
    await route.fulfill({status: 201, contentType: "application/json", body: JSON.stringify({accessToken: "late-registration-token", user: {id: "late-user", email: "race@example.com", role: "user", displayTitle: "Late", emailVerified: false}})});
  });
  const requested = page.waitForRequest(request => new URL(request.url()).pathname === "/api/auth/register");
  await page.locator("#submit").click();
  await requested;
  await page.locator("#login-tab").click();
  const response = waitForPath(page, "/api/auth/register");
  registration.release();
  await response;
  await settleResponse(page);
  await expect(page.locator("#login-tab")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#auth-view")).toBeVisible();
  await expect(page.locator("#workspace-view")).toBeHidden();
});

for(const [name,viewport] of Object.entries(viewports)){
  test(`authenticated workspace exposes a working sign-out control on ${name}`,async({page})=>{
    await page.setViewportSize(viewport);
    await mockAetherApi(page,{withConversation:false});
    await page.route("**/api/auth/logout",route=>route.fulfill({status:204,body:""}));
    await page.goto("/");
    await page.locator("#workspace-view").waitFor({state:"visible"});
    const logout=page.locator("#logout");
    await expect(logout).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)).toBe(false);
    await logout.click();
    await expect(page.locator("#auth-view")).toBeVisible();
    await expect(logout).toBeHidden();
  });
}

test("a failed logout keeps the authenticated workspace and reports the error",async({page})=>{
  await mockAetherApi(page,{withConversation:false});
  await page.route("**/api/auth/logout",route=>route.fulfill({status:500,contentType:"application/json",body:JSON.stringify({error:"Logout unavailable"})}));
  await page.goto("/");
  await page.locator("#workspace-view").waitFor({state:"visible"});
  const logout=page.locator("#logout");
  await logout.click();
  await expect(page.locator("#auth-message")).toHaveText("Sign-out failed. Please try again.");
  await expect(page.locator("#workspace-view")).toBeVisible();
  await expect(page.locator("#auth-view")).toBeHidden();
  await expect(logout).toBeEnabled();
});

test("profile title saves and survives session restoration",async({page})=>{
  await mockAetherApi(page,{withConversation:false});
  await page.goto("/");
  await page.locator("#workspace-view").waitFor({state:"visible"});
  await expect(page.locator("#account-title")).toHaveText("Founder");
  await page.locator("#sidebar-more-toggle").click();
  await page.locator('#sidebar-more-menu [data-section="settings-section"]').click();
  await expect(page.locator("#settings-title")).toHaveValue("Founder");
  await page.locator("#settings-title").fill("  Founder  ");
  await page.locator("#profile-title-form button[type=submit]").click();
  await expect(page.locator("#profile-title-status")).toHaveText(/Personal title saved/);
  await expect(page.locator("#account-title")).toHaveText("Founder");
  await page.reload();
  await page.locator("#workspace-view").waitFor({state:"visible"});
  await expect(page.locator("#account-title")).toHaveText("Founder");
  await expect(page.locator("#settings-title")).toHaveValue("Founder");
});
