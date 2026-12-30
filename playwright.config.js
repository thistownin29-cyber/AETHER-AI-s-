import {defineConfig} from "@playwright/test";

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const args = process.env.PLAYWRIGHT_CHROMIUM_ARGS?.split(/[\s,]+/).filter(Boolean) || [];

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.js",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}{ext}",
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000",
    viewport: {width: 1440, height: 1000},
    reducedMotion: "reduce",
    launchOptions: executablePath ? {executablePath, args} : {args},
    screenshot: "only-on-failure",
    trace: "retain-on-failure"
  },
  expect: {timeout: 10000}
});
