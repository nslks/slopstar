import { defineConfig } from "@playwright/test";

const autoplay = { args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] };

export default defineConfig({
  testDir: "tests",
  outputDir: "/results",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // The application accepts one tab at a time.
  workers: 1,
  forbidOnly: true,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:8000",
    viewport: { width: 1920, height: 1080 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium", launchOptions: autoplay } },
    {
      name: "firefox",
      use: {
        browserName: "firefox",
        launchOptions: { firefoxUserPrefs: { "media.autoplay.default": 0 } },
      },
    },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
});
