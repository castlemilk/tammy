import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  deploymentRequest,
  releaseScript,
  siteLockfile,
  VERCEL_SETTINGS,
} from "./site-cloud-release.mjs";
import { VERCEL_ROUTES } from "./site-release.mjs";

const sha = (letter, length = 40) => letter.repeat(length);

test("the one-deployment settings stand for the reviewed routes", () => {
  assert.equal(VERCEL_SETTINGS.cleanUrls, true);
  assert.equal(VERCEL_SETTINGS.trailingSlash, false);
  const reviewed = VERCEL_ROUTES.filter((route) => route.continue).map((route) => route.headers);
  assert.deepEqual(
    VERCEL_SETTINGS.headers.map((rule) =>
      Object.fromEntries(rule.headers.map(({ key, value }) => [key, value])),
    ),
    reviewed,
  );
});

test("the request is a preview of the one project, with nothing but the two small files", () => {
  const request = deploymentRequest("echo", sha("a"));
  assert.equal(request.requestBody.target, undefined);
  assert.equal(request.requestBody.project, "prj_zlt5QLKUW3QrdkrHuHq7wkqVkU4j");
  assert.equal(
    request.requestBody.projectSettings,
    undefined,
    "Saved project settings stay as they are",
  );
  assert.deepEqual(
    request.requestBody.files.map((file) => file.file),
    ["vercel.json", "release.sh"],
  );
});

test("the script on Vercel serves only the exact files", {
  skip: process.platform !== "linux",
}, () => {
  const root = mkdtempSync(path.join(tmpdir(), "tammy-cloud-release-"));
  try {
    const hash = (value) => createHash("sha256").update(value).digest("hex");
    const pack = (content, listed = content) => {
      const from = mkdtempSync(path.join(root, "pack-"));
      mkdirSync(path.join(from, "public"));
      writeFileSync(path.join(from, "public/index.html"), content);
      writeFileSync(path.join(from, "files.sha256"), `${hash(listed)}  public/index.html\n`);
      execFileSync("tar", ["-czf", path.join(from, "site.tgz"), "files.sha256", "public"], {
        cwd: from,
      });
      return path.join(from, "site.tgz");
    };
    const run = (archive, { files = 1, expected = hash(readFileSync(archive)) } = {}) => {
      const cwd = mkdtempSync(path.join(root, "run-"));
      const script = releaseScript({
        branchCommit: sha("b"),
        archive: expected,
        files,
        commit: sha("a"),
      })
        .replace(/^curl .*$/m, `cp "${archive}" "${cwd}/site.tgz"`)
        .replaceAll("/tmp/site.tgz", `${cwd}/site.tgz`);
      execFileSync("sh", ["-c", script], { cwd, stdio: "pipe" });
      return readFileSync(path.join(cwd, "public/index.html"), "utf8");
    };
    assert.equal(run(pack("site")), "site");
    assert.throws(() => run(pack("site"), { expected: sha("0", 64) }), "Reject another archive");
    assert.throws(() => run(pack("changed", "site")), "Reject a changed file");
    assert.throws(() => run(pack("site"), { files: 2 }), "Reject a missing file");
    assert.throws(() =>
      releaseScript({ branchCommit: "master", archive: sha("0", 64), files: 1, commit: sha("a") }),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the site's part of the lockfile keeps every site package as it is", () => {
  const file = new URL("../pnpm-lock.yaml", import.meta.url);
  assert.ok(existsSync(file));
  const whole = readFileSync(file, "utf8");
  const site = siteLockfile(whole);
  const lines = new Set(whole.split("\n"));
  assert.ok(site.split("\n").every((line) => lines.has(line)));
  const entries = (text, section) => {
    const body = text
      .slice(text.indexOf(`\n${section}:\n`) + section.length + 3)
      .split(/\n(?=\S)/)[0];
    return [...body.matchAll(/^ {2}(\S.*?):(?: \{\})?$/gm)].map((match) =>
      match[1].replaceAll("'", ""),
    );
  };
  assert.deepEqual(entries(site, "importers"), [".", "apps/site", "packages/invoices"]);
  for (const section of ["packages", "snapshots"]) {
    const dropped = entries(whole, section).filter(
      (name) => !entries(site, section).includes(name),
    );
    assert.ok(
      dropped.length > 0 && dropped.every((name) => name.startsWith("@buf/")),
      dropped.join(),
    );
  }
  assert.throws(() =>
    siteLockfile(
      whole.replace("  apps/site:\n", "  apps/site:\n    dependencies:\n      '@buf/x':\n"),
    ),
  );
});
