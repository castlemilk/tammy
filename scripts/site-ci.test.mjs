import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const workflow = readFileSync(
  new URL("../.github/workflows/tammy-site.yml", import.meta.url),
  "utf8",
);

// Inspect the workflow itself without dependencies: CI runs these contracts before
// installing packages. Indentation boundaries deliberately fail closed if its
// structure changes; this is not a general YAML parser.
function job(name) {
  const match = new RegExp(
    `^  ${name}:\\n([\\s\\S]*?)(?=^  [a-z][a-z0-9-]*:|$(?![\\s\\S]))`,
    "m",
  ).exec(workflow.slice(workflow.indexOf("\njobs:\n") + 7));
  assert.ok(match, `Missing job ${name}`);
  return match[1];
}

function steps(body) {
  return [...body.matchAll(/^ {6}- name: ([^\n]+)\n([\s\S]*?)(?=^ {6}- name:|$(?![\s\S]))/gm)].map(
    ([text, name]) => ({ name, text }),
  );
}

function expression(value) {
  assert.match(value, /^[\s\w.='"!&|()/-]+$/, "Review newly introduced expression syntax");
  // The restricted GitHub boolean expressions used here have identical JS
  // semantics for the boolean inputs and exact string contexts in these cases.
  return new Function("github", "inputs", "vars", `return Boolean(${value});`);
}

function jobGate(body) {
  const match = /^ {4}if: >-\n\s+\$\{\{([\s\S]*?)\}\}/m.exec(body);
  assert.ok(match, "Deployment requires an explicit job-level condition");
  return expression(match[1].trim());
}

const verifyJob = job("verify-site");
const deployJob = job("deploy-cloudflare");
const vercelJob = job("deploy-vercel");
const verifySteps = steps(verifyJob);
const deploySteps = steps(deployJob);
const vercelSteps = steps(vercelJob);
const VERCEL_PUBLISH = "Deploy the static export to Vercel production with existing access";

function named(items, name) {
  const matches = items.filter((step) => step.name === name);
  assert.equal(matches.length, 1, `Expected exactly one ${name} step`);
  return matches[0].text;
}

test("one website workflow validates PRs and only master pushes enter the release lane", () => {
  assert.match(workflow, /^name: Tammy website\nrun-name: >-\n/m);
  assert.match(workflow, /format\('PR #\{0\}', github\.event\.pull_request\.number\)/);
  const push = /^ {2}push:\n([\s\S]*?)(?=^ {2}pull_request:)/m.exec(workflow)?.[1];
  assert.ok(push);
  assert.match(push, /^ {4}branches: \[master\]$/m);
  assert.match(workflow, /^ {2}pull_request:\n/m);
  assert.match(workflow, /^ {2}workflow_dispatch:\n/m);
});

test("Cloudflare publication is restricted to trusted master push or explicit master dispatch", () => {
  const allowed = jobGate(deployJob);
  for (const repository of ["castlemilk/tammy", "someone/tammy"])
    for (const ref of ["refs/heads/master", "refs/heads/feature", "refs/pull/48/merge"])
      for (const event_name of ["push", "pull_request", "workflow_dispatch", "workflow_run"])
        for (const deploy_cloudflare of [true, false, undefined]) {
          const expected =
            repository === "castlemilk/tammy" &&
            ref === "refs/heads/master" &&
            (event_name === "push" ||
              (event_name === "workflow_dispatch" && deploy_cloudflare === true));
          assert.equal(
            allowed({ repository, ref, event_name }, { deploy_cloudflare }),
            expected,
            JSON.stringify({ repository, ref, event_name, deploy_cloudflare }),
          );
        }
  assert.match(workflow, /deploy_cloudflare:\n(?: {8}[^\n]*\n)* {8}type: boolean\n/);
  assert.match(workflow, /deploy_cloudflare:\n(?: {8}[^\n]*\n)* {8}default: false\n/);
  assert.match(deployJob, /^ {4}needs: verify-site$/m);
});

test("both jobs require the isolated Cuttlefish identity and fork builds remain blocked", () => {
  for (const body of [verifyJob, deployJob, vercelJob]) {
    const labels = /^ {4}runs-on: \[([^\]]+)\]$/m
      .exec(body)?.[1]
      .split(",")
      .map((s) => s.trim());
    assert.deepEqual(labels, ["self-hosted", "linux", "ARM64", "tammy-linux-ci"]);
    assert.match(body, /test "\$\{RUNNER_OS\}" = Linux/);
    assert.match(body, /test "\$\{RUNNER_ARCH\}" = ARM64/);
    assert.match(body, /test "\$\(uname -m\)" = aarch64/);
    assert.match(body, /cf-vm-\*\) ;;/);
    assert.match(body, /RUNNER_NOT_CUTTLEFISH[^\n]*exit 1/);
  }
  const guard = /^ {4}if: \$\{\{([^\n]+)\}\}$/m.exec(verifyJob);
  assert.ok(guard);
  const allowed = expression(guard[1]);
  for (const head of ["castlemilk/tammy", "someone/tammy"])
    assert.equal(
      allowed(
        {
          event_name: "pull_request",
          repository: "castlemilk/tammy",
          event: { pull_request: { head: { repo: { full_name: head } } } },
        },
        {},
      ),
      head === "castlemilk/tammy",
    );
});

test("publication credentials are isolated to the deployment command", () => {
  const deploy = named(deploySteps, "Deploy the direct Worker with existing Cloudflare access");
  assert.match(deploy, /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}/);
  assert.match(deploy, /CLOUDFLARE_ACCOUNT_ID: \$\{\{ vars\.CLOUDFLARE_ACCOUNT_ID \}\}/);
  assert.match(deploy, /run: node scripts\/site-release\.mjs cloudflare-deploy --output /);
  const vercelDeploy = named(vercelSteps, VERCEL_PUBLISH);
  assert.match(vercelDeploy, /VERCEL_TOKEN: \$\{\{ secrets\.VERCEL_TOKEN \}\}/);
  assert.match(vercelDeploy, /VERCEL_ORG_ID: \$\{\{ vars\.VERCEL_ORG_ID \}\}/);
  assert.match(vercelDeploy, /VERCEL_PROJECT_ID: \$\{\{ vars\.VERCEL_PROJECT_ID \}\}/);
  assert.match(vercelDeploy, /run: node scripts\/site-release\.mjs vercel-deploy --output /);
  assert.doesNotMatch(
    workflow.replace(deploy, "").replace(vercelDeploy, ""),
    /\bsecrets\.|\bCLOUDFLARE_API_TOKEN\b|\bCLOUDFLARE_ACCOUNT_ID\b|\bVERCEL_TOKEN\b/,
  );
  assert.doesNotMatch(
    workflow,
    /^\s*environment:/m,
    "Do not implicitly create a deployment environment",
  );
  assert.match(workflow, /^permissions:\n {2}contents: read\n/m);
  assert.doesNotMatch(workflow, /^\s*\w[\w-]*: write$/m);
});

test("master publication cannot be cancelled by newer workflow runs", () => {
  const top = workflow.slice(0, workflow.indexOf("\njobs:\n"));
  const match = /cancel-in-progress: \$\{\{([^\n]+)\}\}/.exec(top);
  assert.ok(match);
  const cancel = expression(match[1]);
  assert.equal(cancel({ ref: "refs/heads/master" }, {}), false);
  assert.equal(cancel({ ref: "refs/heads/feature" }, {}), true);
  assert.match(
    deployJob,
    /concurrency:\n {6}group: tammy-cloudflare-tammy-site-direct\n {6}cancel-in-progress: false\n/,
  );
});

test("deployment consumes this run's separately prepared direct artifact without rebuilding", () => {
  const download = named(deploySteps, "Download the verified direct artifact from this run");
  assert.match(download, /name: tammy-cloudflare-preparation-\$\{\{ github\.sha \}\}/);
  assert.doesNotMatch(download, /^\s+(github-token|repository|run-id):/m);
  const directUpload = named(verifySteps, "Retain the direct Cloudflare preparation artifact");
  assert.match(directUpload, /name: tammy-cloudflare-preparation-\$\{\{ github\.sha \}\}/);
  assert.match(verifyJob, /prepare --target cloudflare --output /);
  assert.match(verifyJob, /cloudflare-dry-run --output /);
  assert.doesNotMatch(deployJob, /\bpnpm build\b|site-release\.mjs (prepare|build|package)\b/);
  assert.match(
    named(deploySteps, "Install dependencies without deployment credentials"),
    /pnpm install --frozen-lockfile --filter sites-project\.\.\./,
  );
  const publishIndex = deploySteps.findIndex(
    (step) => step.name === "Deploy the direct Worker with existing Cloudflare access",
  );
  const verifyIndex = deploySteps.findIndex(
    (step) => step.name === "Recheck the revision and build before publication",
  );
  assert.ok(verifyIndex >= 0 && verifyIndex < publishIndex);
  assert.match(deploySteps[verifyIndex].text, /GITHUB_SHA/);
  assert.match(deploySteps[verifyIndex].text, /site-release\.mjs verify/);
});

test("actions are immutable pins and deployment evidence excludes raw logs", () => {
  const uses = [...workflow.matchAll(/^\s+uses: (.+)$/gm)].map((match) => match[1]);
  assert.ok(uses.length > 0);
  for (const action of uses) assert.match(action, /^[\w-]+\/[\w-]+@[a-f0-9]{40}$/);
  const uploads = deploySteps.filter((step) => /uses: actions\/upload-artifact@/.test(step.text));
  assert.equal(uploads.length, 1);
  const paths = /path: \|\n((?: {12}[^\n]+\n)+)/.exec(uploads[0].text)?.[1];
  assert.ok(paths);
  assert.deepEqual(
    paths
      .trim()
      .split("\n")
      .map((line) => line.trim()),
    [
      // biome-ignore lint/suspicious/noTemplateCurlyInString: Literal GitHub Actions expression.
      "${{ runner.temp }}/tammy-cloudflare-deployment/deployment-record.json",
      // biome-ignore lint/suspicious/noTemplateCurlyInString: Literal GitHub Actions expression.
      "${{ runner.temp }}/tammy-cloudflare-deployment/live-verification.json",
    ],
  );
  assert.doesNotMatch(uploads[0].text, /path:.*(?:\*|wrangler-output|logs)/);
  assert.match(uploads[0].text, /always\(\)/);
});

test("HTTP acceptance follows publication with the exact receipt and without deployment credentials", () => {
  const publish = deploySteps.findIndex(
    (step) => step.name === "Deploy the direct Worker with existing Cloudflare access",
  );
  const health = deploySteps.findIndex(
    (step) => step.name === "Check published direct routes and canonical metadata",
  );
  assert.ok(health > publish);
  const text = deploySteps[health].text;
  assert.match(text, /verify-direct-deployment\.mjs/);
  assert.match(text, /--revision "\$GITHUB_SHA"/);
  assert.match(
    text,
    /--record "\$RUNNER_TEMP\/tammy-cloudflare-deployment\/deployment-record\.json"/,
  );
  assert.match(
    text,
    /--output "\$RUNNER_TEMP\/tammy-cloudflare-deployment\/live-verification\.json"/,
  );
  assert.doesNotMatch(text, /continue-on-error|secrets\.|always\(\)/);
});

test("the actual CI summary distinguishes publication from failed or absent HTTP acceptance", () => {
  const step = named(deploySteps, "Summarise publication and HTTP acceptance separately");
  const code = /node --input-type=module <<'NODE'\n([\s\S]*?)\n {10}NODE/.exec(step)?.[1];
  assert.ok(code);
  const directory = mkdtempSync(path.join(tmpdir(), "tammy-site-summary-"));
  const output = path.join(directory, "summary.md");
  const evidence = path.join(directory, "tammy-cloudflare-deployment");
  mkdirSync(evidence);
  const run = () =>
    execFileSync(process.execPath, ["--input-type=module", "-e", code], {
      env: {
        ...process.env,
        RUNNER_TEMP: directory,
        GITHUB_STEP_SUMMARY: output,
        GITHUB_SHA: "a".repeat(40),
      },
    });
  try {
    run();
    assert.match(readFileSync(output, "utf8"), /No confirmed receipt/);
    assert.match(readFileSync(output, "utf8"), /Not completed/);
    writeFileSync(output, "");
    writeFileSync(
      path.join(evidence, "deployment-record.json"),
      JSON.stringify({ status: "published", version_id: "example-version" }),
    );
    writeFileSync(path.join(evidence, "live-verification.json"), JSON.stringify({ ok: false }));
    run();
    const text = readFileSync(output, "utf8");
    assert.match(text, /Publication \| published/);
    assert.match(text, /HTTP acceptance \| Failed/);
    assert.doesNotMatch(text, /\| Passed \|/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

function checkArtifactVerification(step, directory, target) {
  const match = /node --input-type=module <<'NODE'\n([\s\S]*?)\n {10}NODE/.exec(step);
  assert.ok(match, "Review changed artifact verification implementation");
  const script = match[1].replace(/^ {10}/gm, "");
  const root = mkdtempSync(path.join(tmpdir(), "tammy-ci-contract-"));
  const artifact = path.join(root, directory);
  mkdirSync(artifact);
  const sha = "a".repeat(40);
  const github = { repository: "castlemilk/tammy", commit_sha: sha };
  const archive = Buffer.from("test source archive bytes");
  const source = { target, github, source_sha256: "source-digest" };
  const build = { ...source, build_sha256: "build-digest" };
  const release = {
    ...build,
    source_archive: {
      path: "source.tar.gz",
      sha256: createHash("sha256").update(archive).digest("hex"),
    },
  };
  const write = () => {
    for (const [name, value] of [
      ["source-provenance.json", source],
      ["build-provenance.json", build],
      ["release-manifest.json", release],
    ])
      writeFileSync(path.join(artifact, name), JSON.stringify(value));
    writeFileSync(path.join(artifact, "source.tar.gz"), archive);
  };
  const run = () =>
    execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      env: { RUNNER_TEMP: root, GITHUB_SHA: sha },
      stdio: "pipe",
    });
  try {
    write();
    assert.doesNotThrow(run);
    source.github = { ...github, commit_sha: "b".repeat(40) };
    write();
    assert.throws(run, "Reject an artifact from a different revision");
    source.github = github;
    for (const other of ["sites", "cloudflare", "vercel"].filter((name) => name !== target)) {
      source.target = other;
      write();
      assert.throws(run, `Reject the separate ${other} artifact`);
    }
    source.target = target;
    write();
    writeFileSync(path.join(artifact, "source.tar.gz"), "tampered");
    assert.throws(run, "Reject source archive tampering before extraction");
    build.source_sha256 = "different";
    write();
    assert.throws(run, "Reject a build associated with another source");
    build.source_sha256 = source.source_sha256;
    build.build_sha256 = "different";
    write();
    assert.throws(run, "Reject a build inconsistent with the release manifest");
    build.build_sha256 = release.build_sha256;
    release.source_archive.path = "../unexpected.tar.gz";
    write();
    assert.throws(run, "Reject an unexpected source archive path");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("the actual artifact verification scripts reject mismatched or tampered inputs", () => {
  checkArtifactVerification(
    named(deploySteps, "Verify the downloaded revision and source archive"),
    "tammy-cloudflare-artifact",
    "cloudflare",
  );
  checkArtifactVerification(
    named(vercelSteps, "Verify the downloaded Vercel revision and source archive"),
    "tammy-vercel-artifact",
    "vercel",
  );
});

test("Vercel publication is restricted to configured trusted master push or explicit dispatch", () => {
  // GitHub evaluates an unset repository variable as an empty string.
  const allowed = jobGate(vercelJob);
  for (const repository of ["castlemilk/tammy", "someone/tammy"])
    for (const ref of ["refs/heads/master", "refs/heads/feature", "refs/pull/65/merge"])
      for (const event_name of ["push", "pull_request", "workflow_dispatch", "workflow_run"])
        for (const deploy_vercel of [true, false, undefined])
          for (const project of [undefined, "", "prj_example"]) {
            const expected =
              repository === "castlemilk/tammy" &&
              ref === "refs/heads/master" &&
              Boolean(project) &&
              (event_name === "push" ||
                (event_name === "workflow_dispatch" && deploy_vercel === true));
            assert.equal(
              allowed(
                { repository, ref, event_name },
                { deploy_vercel },
                { VERCEL_PROJECT_ID: project ?? "" },
              ),
              expected,
              JSON.stringify({ repository, ref, event_name, deploy_vercel, project }),
            );
          }
  assert.match(workflow, /deploy_vercel:\n(?: {8}[^\n]*\n)* {8}type: boolean\n/);
  assert.match(workflow, /deploy_vercel:\n(?: {8}[^\n]*\n)* {8}default: false\n/);
  assert.match(vercelJob, /^ {4}needs: verify-site$/m);
  assert.match(
    vercelJob,
    /concurrency:\n {6}group: tammy-vercel-tammy-site\n {6}cancel-in-progress: false\n/,
  );
});

test("Vercel publication uses this run's verified static export without rebuilding", () => {
  const download = named(vercelSteps, "Download the verified Vercel artifact from this run");
  assert.match(download, /name: tammy-vercel-preparation-\$\{\{ github\.sha \}\}/);
  assert.doesNotMatch(download, /^\s+(github-token|repository|run-id):/m);
  assert.match(
    named(verifySteps, "Retain the Vercel preparation artifact"),
    /name: tammy-vercel-preparation-\$\{\{ github\.sha \}\}/,
  );
  assert.match(verifyJob, /prepare --target vercel --output /);
  assert.doesNotMatch(
    vercelJob,
    /\bpnpm (build|install)\b|site-release\.mjs (prepare|build|package|bundle)\b/,
  );
  const order = [
    "Verify the downloaded Vercel revision and source archive",
    "Restore and verify the exact source and static export",
    "Write the reviewed Vercel output",
    VERCEL_PUBLISH,
    "Confirm tammy.tax serves this exact build",
    "Check tammy.tax routes, canonicals and sitemap",
  ].map((name) => vercelSteps.findIndex((step) => step.name === name));
  assert.ok(
    order.every((index, i) => index >= 0 && (i === 0 || index > order[i - 1])),
    String(order),
  );
  assert.match(
    named(vercelSteps, "Restore and verify the exact source and static export"),
    /site-release\.mjs verify/,
  );
  const live = named(vercelSteps, "Confirm tammy.tax serves this exact build");
  assert.match(
    live,
    /site-release\.mjs vercel-verify-live --output "\$RUNNER_TEMP\/tammy-vercel-output"/,
  );
  assert.doesNotMatch(live, /continue-on-error|secrets\.|always\(\)/);
  const health = named(vercelSteps, "Check tammy.tax routes, canonicals and sitemap");
  assert.match(health, /live-site-preflight\.mjs https:\/\/tammy\.tax/);
  assert.doesNotMatch(health, /continue-on-error|secrets\.|always\(\)/);
  const uploads = vercelSteps.filter((step) => /uses: actions\/upload-artifact@/.test(step.text));
  assert.equal(uploads.length, 1);
  const paths = /path: \|\n((?: {12}[^\n]+\n)+)/.exec(uploads[0].text)?.[1];
  assert.deepEqual(
    paths
      ?.trim()
      .split("\n")
      .map((line) => line.trim()),
    [
      // biome-ignore lint/suspicious/noTemplateCurlyInString: Literal GitHub Actions expression.
      "${{ runner.temp }}/tammy-vercel-output/deployment-record.json",
      // biome-ignore lint/suspicious/noTemplateCurlyInString: Literal GitHub Actions expression.
      "${{ runner.temp }}/tammy-vercel-output/live-verification.json",
    ],
  );
  assert.match(uploads[0].text, /always\(\)/);
});

test("the Vercel summary distinguishes publication from failed or absent acceptance", () => {
  const step = named(vercelSteps, "Summarise the Vercel publication and HTTP acceptance");
  const code = /node --input-type=module <<'NODE'\n([\s\S]*?)\n {10}NODE/.exec(step)?.[1];
  assert.ok(code);
  const directory = mkdtempSync(path.join(tmpdir(), "tammy-vercel-summary-"));
  const output = path.join(directory, "summary.md");
  const evidence = path.join(directory, "tammy-vercel-output");
  mkdirSync(evidence);
  const run = (health, live = health) =>
    execFileSync(process.execPath, ["--input-type=module", "-e", code], {
      env: {
        ...process.env,
        RUNNER_TEMP: directory,
        GITHUB_STEP_SUMMARY: output,
        GITHUB_SHA: "a".repeat(40),
        HEALTH_OUTCOME: health,
        LIVE_OUTCOME: live,
      },
    });
  try {
    run("skipped");
    assert.match(readFileSync(output, "utf8"), /No confirmed record/);
    assert.match(readFileSync(output, "utf8"), /preflight \| Not completed/);
    assert.match(readFileSync(output, "utf8"), /serves this build \| Not completed/);
    writeFileSync(output, "");
    writeFileSync(
      path.join(evidence, "deployment-record.json"),
      JSON.stringify({ status: "published", deployment_id: "dpl_example" }),
    );
    run("skipped", "failure");
    const text = readFileSync(output, "utf8");
    assert.match(text, /Publication \| published/);
    assert.match(text, /serves this build \| Failed/);
    assert.match(text, /preflight \| Not completed/);
    assert.doesNotMatch(text, /\| Passed \|/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("sparse checkout covers the exporter, workflow and test inputs", async () => {
  const { SOURCE_PATHS } = await import("./site-release.mjs");
  const checkout = named(verifySteps, "Check out source");
  const dirs = checkout.split("sparse-checkout: |\n")[1].trim().split(/\s+/);
  for (const file of [...SOURCE_PATHS, ".github/workflows/tammy-site.yml", "scripts/site-ci.test.mjs"]) {
    // Cone mode also includes every file in the repository root.
    if (file.includes("/") || file === "patches")
      assert.ok(dirs.some((dir) => file === dir || file.startsWith(dir + "/")), file);
  }
});

test("only an explicit master Vercel-only release skips Worker preparation", () => {
  const only = expression(/VERCEL_ONLY: \$\{\{ (.+) \}\}/.exec(verifyJob)[1]);
  for (const event_name of ["push", "pull_request", "workflow_dispatch"])
    for (const ref of ["refs/heads/master", "refs/heads/feature"])
      for (const deploy_vercel of [true, false])
        for (const deploy_cloudflare of [true, false])
          assert.equal(
            only({ event_name, ref }, { deploy_vercel, deploy_cloudflare }),
            event_name === "workflow_dispatch" && ref === "refs/heads/master" &&
              deploy_vercel && !deploy_cloudflare,
          );
  const start = verifySteps.findIndex((step) => step.name === "Export the exact checked-out source and workspace dependencies");
  assert.ok(start > verifySteps.findIndex((step) => step.name === "Retain the Vercel preparation artifact"));
  for (const [index, step] of verifySteps.entries()) {
    const worker = index >= start && step.name !== "Record the preparation boundary";
    assert.equal(/^ +if: env.VERCEL_ONLY != 'true'$/m.test(step.text), worker, step.name);
    if (!worker) assert.doesNotMatch(step.text, /tammy-(site|cloudflare)-source|^ +if:/m);
  }
});
