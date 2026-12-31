import {test, expect} from "@playwright/test";
import {mockAetherApi, openPreviewConversation} from "./fixtures.js";

async function openGalaxy(page) {
  await page.locator("#workspace-view").waitFor({state: "visible"});
  if (await page.evaluate(() => matchMedia("(max-width: 850px)").matches)) {
    await page.locator("#sidebar-toggle").click();
  }
  await page.locator('.side-nav [data-section="dashboard-section"]').click();
  await expect(page.locator("#dashboard-section")).toBeVisible();
  await expect(page.locator(".galaxy-view")).toBeVisible();
  await expect(page.locator("body")).toHaveClass(/galaxy-active/);
}

async function expectNoOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test("galaxy uses real navigation, physics controls, and safe chat handoffs", async ({page}) => {
  await page.setViewportSize({width: 1440, height: 1000});
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await mockAetherApi(page);
  await page.goto("/");
  await openPreviewConversation(page);
  await page.locator('.side-nav [data-section="dashboard-section"]').click();
  await expect(page.locator(".galaxy-view")).toBeVisible();
  await expect(page.locator(".galaxy-pill-nav")).toBeVisible();
  await expect(page.locator("#galaxy-canvas")).toBeVisible();
  await expect(page.locator("#dashboard-section .metric-grid")).toBeVisible();
  await expect(page.locator(".section-view")).toHaveCount(20);
  await expect(page.locator("#galaxy-provider-count")).toHaveText("00");
  await expect(page.locator("#galaxy-node-count")).toHaveText("900 NODES");
  await expect(page.locator("#galaxy-canvas")).toHaveAttribute("data-node-count", "900");
  await expect(page.locator("#galaxy-chat-count")).toHaveText("1");
  await expect(page.locator("#galaxy-chat-feed .galaxy-chat-open")).toHaveCount(1);
  await expectNoOverflow(page);

  await page.locator("#galaxy-slider-size").evaluate(input => {
    input.value = "1.6";
    input.dispatchEvent(new Event("input", {bubbles: true}));
  });
  await expect(page.locator("#galaxy-value-size")).toHaveText("1.60×");
  await page.locator('[data-galaxy-action="reform"]').first().click();
  await page.locator('[data-galaxy-target="coding-section"]').first().click();
  await expect(page.locator("#coding-section")).toBeVisible();
  await expect(page.locator("#dashboard-section")).toBeHidden();
  await expect(page.locator("body")).not.toHaveClass(/galaxy-active/);

  await page.locator('.side-nav [data-section="dashboard-section"]').click();
  await expect(page.locator(".galaxy-view")).toBeVisible();
  await page.locator("#galaxy-command-input").fill("Route a real research request");
  await page.locator("#galaxy-command-form").evaluate(form => form.requestSubmit());
  await expect(page.locator("#chat-section")).toBeVisible();
  await expect(page.locator("#chat-input")).toHaveValue("Route a real research request");
  await expect(page.locator("#chat-status")).toContainText("real chat composer");

  await page.locator("#chat-input").fill("Keep this existing draft");
  await page.locator('.side-nav [data-section="dashboard-section"]').click();
  await page.locator("#galaxy-command-input").fill("Do not replace the draft");
  await page.locator("#galaxy-command-form").evaluate(form => form.requestSubmit());
  await expect(page.locator("#chat-input")).toHaveValue("Keep this existing draft");
  await expect(page.locator("#chat-status")).toContainText("existing draft was preserved");

  await page.locator("#chat-input").fill("   ");
  await page.locator('.side-nav [data-section="dashboard-section"]').click();
  await page.locator("#galaxy-command-input").fill("Whitespace must survive");
  await page.locator("#galaxy-command-form").evaluate(form => form.requestSubmit());
  await expect(page.locator("#chat-input")).toHaveValue("   ");
  await page.locator("#chat-input").fill("Keep this existing draft");

  await page.locator('.side-nav [data-section="dashboard-section"]').click();
  await page.locator("#galaxy-chat-feed .galaxy-chat-open").click();
  await expect(page.locator("#chat-section")).toBeVisible();
  await expect(page.locator("#chat-messages .chat-message.assistant")).toContainText("calmer interface");
  await expect(page.locator("#chat-input")).toHaveValue("Keep this existing draft");
  expect(errors).toEqual([]);
  await expectNoOverflow(page);
});

test("galaxy stays usable on a phone without overlapping the tactical layer", async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await mockAetherApi(page, {withConversation: false});
  await page.goto("/");
  await openGalaxy(page);
  await expect(page.locator(".tactical-dock")).toBeHidden();
  await expect(page.locator("#galaxy-canvas")).toBeVisible();
  await expect(page.locator(".galaxy-controls")).toBeVisible();
  await expect(page.locator(".galaxy-right-rail")).toBeVisible();
  await expect(page.locator("#galaxy-motion-state")).toHaveText("REDUCED");
  await expect(page.locator("#galaxy-node-count")).toHaveText("520 NODES");
  await expect(page.locator("#galaxy-canvas")).toHaveAttribute("data-node-count", "520");
  await expect(page.locator(".galaxy-tile")).toHaveCount(4);
  await expectNoOverflow(page);

  await page.locator('.galaxy-pill-tab[data-galaxy-target="coding-section"]').click();
  await expect(page.locator("#coding-section")).toBeVisible();
  await expect(page.locator("#dashboard-section")).toBeHidden();
  await expectNoOverflow(page);
  await openGalaxy(page);
  await page.locator('[data-galaxy-action="reset"]').click();
  await expect(page.locator("#galaxy-value-size")).toHaveText("1.00×");
  await expect(page.locator("#galaxy-value-link")).toHaveText("0.24");
  expect(errors).toEqual([]);
  await expectNoOverflow(page);
});

test("galaxy preserves its layout and keyboard/reduced-motion affordances", async ({page}) => {
  await page.setViewportSize({width: 1440, height: 1000});
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await mockAetherApi(page, {withConversation: false});
  await page.goto("/");
  await openGalaxy(page);
  const canvas = page.locator("#galaxy-canvas");
  const initialRevision = await canvas.getAttribute("data-layout-revision");
  const initialSeed = await canvas.getAttribute("data-layout-seed");
  expect(initialRevision).toBe("1");
  expect(initialSeed).toBe("41e7e2");

  const command = page.locator("#galaxy-command-input");
  await command.focus();
  await expect(command).toBeFocused();
  expect(await command.evaluate(input => getComputedStyle(input).outlineStyle)).toBe("solid");
  expect(await command.evaluate(input => getComputedStyle(input).outlineWidth)).toBe("2px");

  await page.evaluate(() => document.documentElement.classList.add("reduce-motion"));
  await page.waitForTimeout(100);
  expect(await page.locator(".galaxy-pill-nav").evaluate(nav => getComputedStyle(nav).transitionProperty)).toBe("none");
  await expect(canvas).toHaveAttribute("data-layout-revision", initialRevision);
  await page.setViewportSize({width: 1441, height: 1000});
  await page.waitForTimeout(150);
  await expect(canvas).toHaveAttribute("data-layout-revision", initialRevision);

  await page.emulateMedia({reducedMotion: "no-preference"});
  await page.evaluate(() => document.documentElement.classList.add("reduce-motion"));
  const tile = page.locator(".galaxy-tile").first();
  await tile.hover();
  expect(await tile.evaluate(element => getComputedStyle(element).transform)).toBe("none");

  await page.setViewportSize({width: 390, height: 844});
  await expect(canvas).toHaveAttribute("data-node-count", "520");
  await expect(canvas).toHaveAttribute("data-layout-seed", initialSeed);
  await page.setViewportSize({width: 1441, height: 1000});
  await expect(canvas).toHaveAttribute("data-node-count", "900");
  await expect(canvas).toHaveAttribute("data-layout-seed", initialSeed);

  await page.locator('[data-galaxy-action="reform"]').first().click();
  await expect(canvas).not.toHaveAttribute("data-layout-revision", initialRevision);
  await expect(canvas).not.toHaveAttribute("data-layout-seed", initialSeed);
  expect(errors).toEqual([]);
  await expectNoOverflow(page);
});

test("galaxy layout has no horizontal overflow across workspace breakpoints", async ({page}) => {
  await mockAetherApi(page, {withConversation: false});
  await page.goto("/");
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({width, height: 900});
    await openGalaxy(page);
    await expect(page.locator(".galaxy-view")).toBeVisible();
    await expectNoOverflow(page);
    await page.locator("#dashboard-section .metric-grid").scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => {
      const dashboard = document.querySelector("#dashboard-section").getBoundingClientRect();
      const metrics = document.querySelector("#dashboard-section .metric-grid").getBoundingClientRect();
      return metrics.top >= dashboard.top && metrics.bottom <= dashboard.bottom;
    })).toBe(true);
    await page.locator("#dashboard-section").evaluate(section => { section.scrollTop = 0; });
    await page.locator('.galaxy-pill-tab[data-galaxy-target="chat-section"]').click();
    await expect(page.locator("#chat-section")).toBeVisible();
  }
});
