import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

for (const [file, count] of [
  ["foundation-ci", 3],
  ["web-ci", 2],
]) {
  test(`${file} validates PRs once, preserves master and manual gates, and keys Go by the service modules`, () => {
    const url = new URL(`../.github/workflows/${file}.yml`, import.meta.url);
    const workflow = YAML.parse(readFileSync(url, "utf8"));
    assert.deepEqual(workflow.on, {
      push: { branches: ["master"] },
      pull_request: null,
      workflow_dispatch: null,
    });
    const steps = Object.values(workflow.jobs)
      .flatMap((job) => job.steps)
      .filter((step) => step.uses?.startsWith("actions/setup-go@"));
    assert.equal(steps.length, count);
    for (const step of steps) {
      assert.equal(step.with["cache-dependency-path"], "services/*/go.sum");
      assert.notEqual(step.with.cache, false);
    }
  });
}

function fixture(t, platform = "Darwin") {
  const cwd = mkdtempSync(join(tmpdir(), "tammy-pre-push-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const bin = join(cwd, ".git");
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  git("init", "-q");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "-c",
    "core.hooksPath=.git/no-hooks",
    "commit",
    "--allow-empty",
    "-qm",
    "test",
  );
  const sha = git("rev-parse", "HEAD");
  const hook = fileURLToPath(new URL("../.githooks/pre-push", import.meta.url));
  const log = join(bin, "checks");
  writeFileSync(log, "");
  // Keep the actual Git checks and isolate all expensive commands.
  const alias = join(bin, "temporary directory");
  symlinkSync(realpathSync(cwd), alias, "junction");
  writeFileSync(
    join(bin, "uname"),
    '#!/bin/sh\nif [ "$1" = -m ]; then echo arm64; else echo "$PLATFORM"; fi\n',
    { mode: 0o755 },
  );
  for (const tool of ["node", "pnpm", "go"]) {
    const file = join(bin, tool);
    writeFileSync(
      file,
      '#!/bin/sh\nif [ "$PLATFORM" = Darwin ] && [ "$TMPDIR" != "$EXPECTED_TMP" ]; then exit 42; fi\necho "$* $TAMMY_EVIDENCE_SUBJECT_REVISION" >> "$LOG"\n[ "$*" != "$FAIL" ]\n',
    );
    chmodSync(file, 0o755);
  }
  const run = (input, fail = "") =>
    spawnSync("sh", [hook], {
      cwd,
      input,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: bin + delimiter + process.env.PATH,
        LOG: log,
        PLATFORM: platform,
        TMPDIR: alias,
        EXPECTED_TMP: realpathSync(cwd),
        FAIL: fail,
        TAMMY_EVIDENCE_SUBJECT_REVISION: "",
      },
    });
  const pushed = `HEAD ${sha} refs/heads/test ${"0".repeat(sha.length)}\n`;
  return {
    sha,
    run,
    pushed,
    checks: () =>
      readFileSync(log, "utf8")
        .trim()
        .split("\n")
        .map((line) => line.trim()),
  };
}

test("macOS resolves the private temp alias before testing the checked-out commit once", (t) => {
  const { sha, run, pushed, checks } = fixture(t);
  const result = run(pushed + pushed.replace("refs/heads/test", "refs/heads/another"));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(checks(), [
    "scripts/check-clean-tree.mjs",
    "check:toolchain",
    `proto:descriptors:verify ${sha}`,
    "lint",
    "sbr-helper:build",
    "test",
    "core:build",
    "web:test",
    "--dir apps/site test",
    "scripts/check-clean-tree.mjs",
  ]);
});

test("no test claims for tags, deleted refs or the wrong checkout", (t) => {
  const { sha, run, pushed, checks } = fixture(t);
  assert.equal(
    run(
      pushed.replace("refs/heads/", "refs/tags/") +
        `(delete) ${"0".repeat(sha.length)} refs/heads/old ${sha}\n`,
    ).status,
    0,
  );
  assert.equal(run(pushed + pushed.replace(sha, "1".repeat(sha.length))).status, 1);
  assert.deepEqual(checks(), [""]);
});

test("a failed check blocks the push and stops subsequent checks", (t) => {
  const { run, pushed, checks } = fixture(t);
  assert.equal(run(pushed, "test").status, 1);
  assert.equal(checks().at(-1), "test");
});

test("portable checks retain the packages, Go, desktop, web and site without macOS plist tools", (t) => {
  const { run, pushed, checks } = fixture(t, "Linux");
  const result = run(pushed);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(checks().slice(4), [
    "--test scripts/ci-feedback.test.mjs scripts/check-foundation-evidence.test.mjs scripts/verify-descriptor-evidence.test.mjs scripts/site-ci.test.mjs",
    "test ./services/core/...",
    "--filter @tammy/invoices test",
    "--filter @tammy/reporting test",
    "--filter @tammy/local-api test",
    "desktop:test",
    "--dir apps/web test",
    "--dir apps/web exec node --import tsx --test server/*.test.mjs",
    "--dir apps/site test",
    "scripts/check-clean-tree.mjs",
  ]);
});
