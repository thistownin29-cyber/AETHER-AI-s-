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
