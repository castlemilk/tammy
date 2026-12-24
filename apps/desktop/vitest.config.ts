import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Give each test window its own jsdom storage.
    execArgv: process.allowedNodeEnvironmentFlags.has("--no-experimental-webstorage")
      ? ["--no-experimental-webstorage"]
      : [],
    server: {
      deps: {
        inline: ["electron-conveyor"],
      },
    },
    globals: false,
    restoreMocks: true,
    clearMocks: true,
    // These limits only catch a test that hangs. A slow answer from a busy machine isn't a failure.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Only the renderer needs a window. Starting one for main-process files doubled their run time.
    projects: [
      {
        extends: true,
        test: {
          name: "app",
          environment: "jsdom",
          include: ["src/app/**/*.test.ts", "src/app/**/*.test.tsx"],
          setupFiles: ["src/app/test/setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "process",
          environment: "node",
          include: ["src/{conveyor,main,preload,shared}/**/*.test.ts"],
        },
      },
    ],
  },
});
