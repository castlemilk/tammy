import { defineConfig } from "@playwright/test";

/**
 * Opens the public website (apps/site) in a real browser. It lives here because this package already
 * has Playwright. `pnpm site:narrow` builds the site first.
 */
export default defineConfig({
  testDir: "tests/site",
  timeout: 60_000,
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4390",
    browserName: "chromium",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "pnpm --dir ../site exec vinext start --hostname 127.0.0.1 --port 4390",
    url: "http://127.0.0.1:4390/sitemap.xml",
    timeout: 120_000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
  },
});
