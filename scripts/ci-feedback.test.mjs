import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

for (const [file, count] of [
  ["foundation-ci", 3],
  ["web-ci", 1],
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

function fixture(t) {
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
  for (const tool of ["node", "pnpm"]) {
    const file = join(bin, tool);
    writeFileSync(
      file,
      '#!/bin/sh\necho "$* $TAMMY_EVIDENCE_SUBJECT_REVISION" >> "$LOG"\n[ "$*" != "$FAIL" ]\n',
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

test("one local test pass for multiple refs at the checked-out commit", (t) => {
  const { sha, run, pushed, checks } = fixture(t);
  const result = run(pushed + pushed.replace("refs/heads/test", "refs/heads/another"));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(checks(), [
    "scripts/check-clean-tree.mjs",
    "check:toolchain",
    `proto:descriptors:verify ${sha}`,
    "lint",
    "test",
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
