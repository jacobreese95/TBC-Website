// Playwright smoke & visual-regression test configuration (Chromium only).
const { defineConfig } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const qa = require("./qa.config.json");

// Never reuse a server that is already listening: on a shared machine it may be
// serving a different checkout, so the tests would silently run against the wrong
// files. Always start this checkout's own server, on QA_PORT if set, otherwise on
// a free port picked now. The chosen port is written back to QA_PORT so every
// process that loads this config (workers, UI mode) uses the same port.
function pickFreePort() {
  const out = execFileSync(process.execPath, ["-e",
    "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close();});",
  ], { encoding: "utf8" });
  return Number(out.trim());
}
const port = Number(process.env.QA_PORT) || pickFreePort();
process.env.QA_PORT = String(port);
const siteRoot = qa.siteRoot || ".";

module.exports = defineConfig({
  testDir: "./tests",
  snapshotPathTemplate: "{testDir}/__screenshots__/{testFileName}/{arg}{ext}",
  timeout: 60_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  retries: 0,
  reporter: process.env.CI ? [["list"], ["github"]] : [["list"]],
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01,
      animations: "disabled",
    },
  },
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    browserName: "chromium",
    serviceWorkers: "block",
  },
  webServer: {
    command: `node scripts/static-server.mjs "${siteRoot}" ${port}`,
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
