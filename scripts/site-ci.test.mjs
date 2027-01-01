import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const workflow = readFileSync(
  new URL("../.github/workflows/tammy-site.yml", import.meta.url),
  "utf8",
);
const jobs = workflow.slice(workflow.indexOf("\njobs:\n") + 7);

// Inspect the workflow itself without dependencies: CI runs these contracts before
// installing packages. This is not a general YAML parser.
function expression(value) {
  assert.match(value, /^[\s\w.='"!&|()/-]+$/, "Review newly introduced expression syntax");
  // The restricted GitHub boolean expressions used here have identical JS
  // semantics for the exact string contexts in these cases.
  return new Function("github", `return Boolean(${value});`);
}

test("the website workflow only checks: a merge starts nothing and nothing in it can publish", () => {
  const triggers = workflow.slice(
    workflow.indexOf("\non:\n") + 5,
    workflow.indexOf("\npermissions:"),
  );
  assert.deepEqual(
    [...triggers.matchAll(/^ {2}(\w+):/gm)].map((match) => match[1]),
    ["workflow_dispatch", "pull_request"],
  );
  assert.deepEqual(
    [...jobs.matchAll(/^ {2}([a-z][\w-]*):$/gm)].map((match) => match[1]),
    ["verify-site"],
  );
  assert.doesNotMatch(workflow, /secrets\.|_TOKEN\b|vercel-deploy|cloudflare-deploy|wrangler/i);
  assert.doesNotMatch(workflow, /^\s*environment:/m);
  assert.match(workflow, /^permissions:\n {2}contents: read\n/m);
  assert.doesNotMatch(workflow, /^\s*\w[\w-]*: write$/m);
});

test("it checks the same build that a release publishes", () => {
  assert.match(jobs, /site-release\.mjs prepare --target vercel --output /);
  assert.match(jobs, /pnpm install --frozen-lockfile --filter sites-project\.\.\.\n/);
  assert.match(
    jobs,
    /pnpm build\n\s+node scripts\/site-release\.mjs verify\n\s+node scripts\/site-release\.mjs vercel-output --output /,
  );
  assert.doesNotMatch(jobs, /continue-on-error/);
});

test("the job requires the isolated Cuttlefish identity and fork builds remain blocked", () => {
  const labels = /^ {4}runs-on: \[([^\]]+)\]$/m
    .exec(jobs)?.[1]
    .split(",")
    .map((s) => s.trim());
  assert.deepEqual(labels, ["self-hosted", "linux", "ARM64", "tammy-linux-ci"]);
  assert.match(jobs, /test "\$\{RUNNER_OS\}" = Linux/);
  assert.match(jobs, /test "\$\{RUNNER_ARCH\}" = ARM64/);
  assert.match(jobs, /test "\$\(uname -m\)" = aarch64/);
  assert.match(jobs, /cf-vm-\*\) ;;/);
  assert.match(jobs, /RUNNER_NOT_CUTTLEFISH[^\n]*exit 1/);
  const guard = /^ {4}if: \$\{\{([^\n]+)\}\}$/m.exec(jobs);
  assert.ok(guard);
  const allowed = expression(guard[1]);
  for (const head of ["castlemilk/tammy", "someone/tammy"])
    assert.equal(
      allowed({
        event_name: "pull_request",
        repository: "castlemilk/tammy",
        event: { pull_request: { head: { repo: { full_name: head } } } },
      }),
      head === "castlemilk/tammy",
    );
});

test("actions are immutable pins", () => {
  const uses = [...workflow.matchAll(/^\s+uses: (.+)$/gm)].map((match) => match[1]);
  assert.ok(uses.length > 0);
  for (const action of uses) assert.match(action, /^[\w-]+\/[\w-]+@[a-f0-9]{40}$/);
});
