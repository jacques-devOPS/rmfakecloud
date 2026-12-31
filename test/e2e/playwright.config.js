// Browser tests against a real server started with an empty data folder.
const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests",
  retries: 0,
  use: { baseURL: "http://127.0.0.1:3000", trace: "retain-on-failure" },
  projects: [
    // Chromium once more, with scroll bars that take room, as a desktop shows them (the tests'
    // browser hides them by default): the Thumbnails tests (LAB step 5k). A project and a job
    // of its own (.github/workflows), so a failure here does not keep the chromium tests
    // from running; thumbs.spec.js checks that this run does draw such scroll bars.
    { name: "chromium_bars", testMatch: /thumbs\.spec\.js/, use: { ...devices["Desktop Chrome"], launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } } },
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    // phones, with touch: the layout, viewer, viewer-position, page-by-page and Screen Share checks (S1, V1, #162, DC2). Chromium at the Fold's folded size
    // (#76), WebKit as an iPhone.
    {
      name: "phone_chromium",
      testMatch: /(layout|viewer|position|pages|screenshare)\.spec\.js/,
      use: { ...devices["Pixel 7"], viewport: { width: 396, height: 532 }, deviceScaleFactor: 3.15 },
    },
    { name: "phone_webkit", testMatch: /(layout|viewer|position|pages|screenshare)\.spec\.js/, use: { ...devices["iPhone 13"] } },
  ],
  webServer: {
    command: "./serve.sh",
    url: "http://127.0.0.1:3000",
    timeout: 30000,
  },
});
