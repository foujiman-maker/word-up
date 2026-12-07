// End-to-end tests: `npm run e2e`. Uses the Chrome already installed on this computer
// (channel "chrome"), so no browser download is needed.
const { defineConfig, devices } = require("@playwright/test");

const PORT = 8090;

module.exports = defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: true,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: "chrome",
    locale: "th-TH",
    serviceWorkers: "block",
    reducedMotion: "reduce",
    trace: "retain-on-failure"
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"], channel: "chrome" } }
  ],
  webServer: {
    command: `node scripts/serve-static.cjs ${PORT} 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: !process.env.CI
  }
});
