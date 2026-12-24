import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 20000,
  fullyParallel: true, // Each test starts its own SSCE2 server with its own home folder
  workers: 4,
  reporter: process.env.GITHUB_ACTIONS ? [["list"], ["github"]] : "list", // "github" shows each failure on the pull request
  use: {
    screenshot: "only-on-failure",
    // To use an installed browser: E2E_BROWSER=/usr/bin/brave-origin bun run test:e2e
    launchOptions: { executablePath: process.env.E2E_BROWSER },
  },
});
