import {test, expect} from "@playwright/test";
import {mockAetherApi} from "./fixtures.js";

test("coding preview executes sandboxed JavaScript without CSP errors", async ({page}) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  await mockAetherApi(page);
  const response = await page.goto("/");
  await page.locator("#workspace-view").waitFor({state: "visible"});
  const nonce = await page.locator('meta[name="aether-csp-nonce"]').getAttribute("content");
  expect(nonce).toMatch(/^[a-f0-9]{64}$/);
  expect(response.headers()["content-security-policy"]).toContain(`'nonce-${nonce}'`);
  expect(await page.content()).not.toContain("__AETHER_CSP_NONCE__");
  await page.locator('.side-nav [data-section="coding-section"]').click();
  await page.locator("#coding-section").waitFor({state: "visible"});

  const preview = page.frameLocator("#code-preview");
  await expect(preview.locator("body")).toContainText("Hello AETHER");
  await page.locator(".coding-file").filter({hasText: "app.js"}).click();
  await page.locator("#code-editor").fill("document.body.dataset.previewRan='yes';document.body.textContent='Preview JavaScript executed';");
  await page.locator("#code-run").click();
  await expect(preview.locator("body")).toHaveAttribute("data-preview-ran", "yes");
  await expect(preview.locator("body")).toHaveText("Preview JavaScript executed");
  expect(errors).toEqual([]);
});
