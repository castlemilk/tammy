// Checks and builds tammy.tax, then hands the finished files to Vercel without compiling anything there.
//
//   node scripts/site-cloud-release.mjs --output /abs/dir [--push]
//
// Without --push it only checks and builds. With --push the commit must be the tip of master: the finished files go to
// a branch of their own, and deployment.json holds the request that publishes them. See VERCEL-RELEASE-RUNBOOK.md.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPOSITORY = "castlemilk/tammy";
const TEAM = "team_xE5DMN3hIo8aPqyHNkBybg8r";
const PROJECT = "prj_zlt5QLKUW3QrdkrHuHq7wkqVkU4j";
const IMPORTERS = [".", "apps/site", "packages/invoices"];
const sha256 = (value) => createHash("sha256").update(value).digest("hex");

/** With these settings `vercel build` 56.4.1 writes exactly VERCEL_ROUTES. They apply to one deployment, never to the project. */
export const VERCEL_SETTINGS = {
  $schema: "https://openapi.vercel.sh/vercel.json",
  framework: null,
  installCommand: "",
  buildCommand: "sh release.sh",
  outputDirectory: "public",
  cleanUrls: true,
  trailingSlash: false,
  headers: [
    { source: "/(.*).rsc", headers: [{ key: "Content-Type", value: "text/x-component" }] },
    {
      source: "/_next/static/(.*)",
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    },
  ],
};

/** What runs on Vercel: fetch the finished files at one fixed commit, check every one, and serve them. */
export function releaseScript({ branchCommit, archive, files, commit }) {
  for (const value of [branchCommit, commit])
    if (!/^[0-9a-f]{40}$/.test(value)) throw new Error("Expected a full commit SHA");
  if (!/^[0-9a-f]{64}$/.test(archive) || !Number.isInteger(files) || files < 1)
    throw new Error("Expected the archive's SHA-256 and its number of files");
  return `set -eu
curl -fsSL --retry 3 "https://raw.githubusercontent.com/${REPOSITORY}/${branchCommit}/site.tgz" -o /tmp/site.tgz
echo "${archive}  /tmp/site.tgz" | sha256sum -c -
rm -rf public
tar -xzf /tmp/site.tgz
sha256sum -c --quiet files.sha256
test "$(find public -type f | wc -l)" -eq ${files}
echo "TAMMY_OUTPUT_MATCHES ${files} files of ${commit}"
`;
}

/** The arguments for Vercel's create_deployment. It makes a private preview until target is set to production. */
export function deploymentRequest(script, commit) {
  const file = (name, data) => ({ file: name, data, encoding: "utf-8" });
  return {
    teamId: TEAM,
    skipAutoDetectionConfirmation: "1",
    requestBody: {
      name: "tammy-site",
      project: PROJECT,
      files: [
        file("vercel.json", `${JSON.stringify(VERCEL_SETTINGS, null, 2)}\n`),
        file("release.sh", script),
      ],
      meta: { tammyCommit: commit },
    },
  };
}

/**
 * The site's own part of the lockfile, with the same versions and hashes. pnpm otherwise asks buf.build about a package
 * that only the apps use, and a cloud computer may not be able to reach it.
 */
export function siteLockfile(text) {
  let section = "";
  let skip = false;
  const kept = text.split("\n").filter((line) => {
    if (/^\S/.test(line)) [section, skip] = [line.replace(/:.*$/, ""), false];
    else if (/^ {2}\S/.test(line)) {
      const key = line.trim().replace(/^'([^']+)'.*$|^([^':]+(?::[^\s:]+)*):.*$/, "$1$2");
      if (section === "importers") skip = !IMPORTERS.includes(key);
      else skip = ["packages", "snapshots"].includes(section) && key.startsWith("@buf/");
    }
    return !skip;
  });
  const result = kept.join("\n");
  if (result.includes("@buf/"))
    throw new Error("The site now uses a buf.build package; install it properly.");
  for (const name of IMPORTERS)
    if (!new RegExp(`^ {2}'?${name.replaceAll(".", "\\.")}'?:`, "m").test(result))
      throw new Error(`The lockfile has no entry for ${name}`);
  return result;
}

function release(root, output, push) {
  const run = (cwd, command, ...args) => {
    console.log(`\n> ${command} ${args.join(" ")}`);
    execFileSync(command, args, { cwd, stdio: "inherit" });
  };
  const git = (args, input) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8", input }).trim();
  const { engines } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  for (const [tool, version] of Object.entries(engines)) {
    const found = execFileSync(tool, ["--version"], { cwd: root, encoding: "utf8" })
      .trim()
      .replace(/^v/, "");
    if (found !== version) throw new Error(`Use ${tool} ${version}, not ${found}`);
  }
  if (git(["status", "--porcelain"])) throw new Error("Commit or remove every change first.");
  const commit = git(["rev-parse", "HEAD"]);
  const isMaster = () => git(["ls-remote", "origin", "refs/heads/master"]).startsWith(commit);
  if (push && !isMaster()) throw new Error("Only the newest commit on master can be released.");
  if (!path.isAbsolute(output ?? "") || existsSync(output))
    throw new Error("Pass --output with a new absolute directory.");
  mkdirSync(output);

  const source = path.join(output, "source");
  const site = (...args) => run(source, "pnpm", "--dir", "apps/site", ...args);
  run(
    root,
    "node",
    "--test",
    "scripts/site-release.test.mjs",
    "scripts/site-ci.test.mjs",
    "scripts/site-cloud-release.test.mjs",
  );
  run(
    root,
    "node",
    "scripts/site-release.mjs",
    "prepare",
    "--target",
    "vercel",
    "--output",
    source,
  );
  const lockfile = path.join(source, "pnpm-lock.yaml");
  const exact = readFileSync(lockfile);
  const { atime, mtime } = statSync(lockfile);
  writeFileSync(lockfile, siteLockfile(exact.toString("utf8")));
  try {
    run(source, "pnpm", "install", "--frozen-lockfile", "--filter", "sites-project...");
  } finally {
    writeFileSync(lockfile, exact);
    utimesSync(lockfile, atime, mtime); // A newer lockfile would make pnpm install again.
  }
  site("typecheck");
  site("lint");
  run(source, "pnpm", "--dir", "packages/invoices", "typecheck");
  run(source, "pnpm", "--dir", "packages/invoices", "test");
  site("test");
  site("editorial:lint");
  site("seo:check");
  run(
    source,
    "node",
    "--test",
    "apps/site/scripts/live-site-preflight.test.mjs",
    "apps/site/scripts/verify-direct-deployment.test.mjs",
  );
  run(source, "pnpm", "build");
  run(source, "node", "scripts/site-release.mjs", "verify");
  run(
    source,
    "node",
    "scripts/site-release.mjs",
    "vercel-output",
    "--output",
    path.join(output, "vercel"),
  );

  const pack = path.join(output, "pack");
  cpSync(path.join(output, "vercel/.vercel/output/static"), path.join(pack, "public"), {
    recursive: true,
  });
  const files = readdirSync(path.join(pack, "public"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(pack, path.join(entry.parentPath, entry.name)))
    .toSorted();
  writeFileSync(
    path.join(pack, "files.sha256"),
    files.map((name) => `${sha256(readFileSync(path.join(pack, name)))}  ${name}\n`).join(""),
  );
  const archive = path.join(output, "site.tgz");
  run(
    pack,
    "tar",
    "--sort=name",
    "--mtime=@0",
    "--owner=0",
    "--group=0",
    "--numeric-owner",
    "-czf",
    archive,
    "files.sha256",
    "public",
  );
  console.log(`\nChecked and built ${files.length} files of ${commit}.`);
  if (!push)
    return console.log("Nothing was pushed. Run it again on master with --push to release.");

  if (!isMaster())
    throw new Error("Master moved on while this was building. Start again from its newest commit.");
  const blob = git(["hash-object", "-w", archive]);
  const tree = git(["mktree"], `100644 blob ${blob}\tsite.tgz\n`);
  const branchCommit = git(["commit-tree", tree, "-m", `Finished files of tammy.tax at ${commit}`]);
  const branch = `site-release/${commit.slice(0, 8)}`;
  run(root, "git", "push", "origin", `${branchCommit}:refs/heads/${branch}`);
  const script = releaseScript({
    branchCommit,
    archive: sha256(readFileSync(archive)),
    files: files.length,
    commit,
  });
  const request = path.join(output, "deployment.json");
  writeFileSync(request, `${JSON.stringify(deploymentRequest(script, commit), null, 2)}\n`);
  console.log(
    `\nPushed ${branch}. Send ${request} to Vercel's create_deployment for a preview, then again with "target": "production".`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const output = args[args.indexOf("--output") + 1];
  try {
    if (
      !args.includes("--output") ||
      args.some((arg) => arg.startsWith("--") && !["--output", "--push"].includes(arg))
    )
      throw new Error("Usage: node scripts/site-cloud-release.mjs --output /abs/dir [--push]");
    release(process.cwd(), output, args.includes("--push"));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
