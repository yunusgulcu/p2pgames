import config from "./playwright.config.js";

// The tables' screenshots, taken and compared (e2e/look.sh): the tests tagged
// @look alone, and every table's (*.look.js), at each size, on a server
// started for them, so never another copy's
export default {
  ...config,
  testMatch: ["*.e2e.js", "*.look.js"],
  projects: config.projects.map((p) => ({
    ...p,
    grep: /@look\b/,
    ...(p.testMatch && { testMatch: [...p.testMatch, "*.look.js"] }),
  })),
  ignoreSnapshots: false,
  snapshotPathTemplate:
    "test-results-look/{projectName}-{testFileName}-{arg}{ext}",
  expect: { toHaveScreenshot: { stylePath: "e2e/screenshot.css" } },
  reporter: [["line"], ["html"]],
  webServer: config.webServer.map((s) =>
    s.url === config.use.baseURL ? { ...s, reuseExistingServer: false } : s,
  ),
};
