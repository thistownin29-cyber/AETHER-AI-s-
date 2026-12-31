import {test,expect} from "@playwright/test";
import {mockAetherApi} from "./fixtures.js";

const viewports={
  desktop:{width:1440,height:1000},
  tablet:{width:834,height:1112},
  mobile:{width:390,height:844}
};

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
