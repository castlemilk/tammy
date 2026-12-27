#!/usr/bin/env python3
"""Check and release tammy.tax from a cloud computer, by running the jobs of .github/workflows/tammy-site.yml as written.

  tammy_release.py check      <repo> <work>   every step of verify-site, on the exact clean commit
  tammy_release.py preview    <repo> <work>   upload that build as a private preview (never --prod)
  tammy_release.py production <repo> <work>   the deploy-vercel steps on that same build: upload, exact-build check, route check
  tammy_release.py stale      <repo> <work>   list website runs still waiting on master (cancels nothing)

<repo> is a clean checkout, <work> a new empty folder outside it. VERCEL_TOKEN must already be in the environment for
preview and production; it is never printed, never an argument, and no check or build step can see it.
"""
import hashlib, json, os, re, subprocess, sys, time
import yaml

ORG, PROJECT = "team_xE5DMN3hIo8aPqyHNkBybg8r", "prj_zlt5QLKUW3QrdkrHuHq7wkqVkU4j"
WF = ".github/workflows/tammy-site.yml"
IDENTITY = "Verify Cuttlefish Linux runner identity"
KEEP = ["PATH", "HOME", "USER", "LANG", "HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "NO_PROXY", "no_proxy", "NODE_EXTRA_CA_CERTS", "SSL_CERT_FILE", "COREPACK_HOME"]

def out(*a, **k): return subprocess.check_output(a, text=True, **k).strip()
def stop(m): sys.exit("STOPPED: " + m)
def load(p): return json.load(open(p)) if os.path.exists(p) else stop(f"{os.path.basename(p)} is missing: run the earlier step first")
def save(p, v): json.dump(v, open(p, "w"), indent=1)

def commit(repo):
    if out("git", "status", "--porcelain", "--untracked-files=all", cwd=repo): stop("the checkout has uncommitted changes")
    return out("git", "rev-parse", "HEAD", cwd=repo)

def base_env(tmp, sha):
    env = {k: os.environ[k] for k in KEEP if k in os.environ}
    # NODE_USE_ENV_PROXY lets the repo's own live checks (Node fetch) use the cloud computer's proxy.
    env.update(CI="true", NODE_USE_ENV_PROXY="1", RUNNER_TEMP=tmp, GITHUB_SHA=sha, GITHUB_REPOSITORY="castlemilk/tammy", GITHUB_STEP_SUMMARY=tmp + "/summary.md",
               RUNNER_OS="Linux", RUNNER_ARCH="ARM64" if os.uname().machine == "aarch64" else "X64", RUNNER_NAME="cloud-session")
    return env

def upload_path(tmp):
    """Vercel's pinned uploader can't use a proxy under Node 26 (it can under Node 22), so behind a proxy only `npx` runs on Node 22."""
    if not any(os.environ.get(k) for k in ("HTTPS_PROXY", "https_proxy")): return os.environ["PATH"]
    old = os.environ.get("UPLOAD_NODE_BIN", "/opt/node22/bin")
    if not os.path.exists(old + "/npx"): stop("behind a proxy the upload needs Node 22: set UPLOAD_NODE_BIN to its bin folder")
    d = tmp + "-npx"; os.makedirs(d, exist_ok=True)
    with open(d + "/npx", "w") as f: f.write(f'#!/bin/sh\nPATH="{old}:$PATH" exec "{old}/npx" "$@"\n')
    os.chmod(d + "/npx", 0o755); return d + ":" + os.environ["PATH"]

def run_job(repo, tmp, sha, job, skip=()):
    steps, rows, outcomes, failed = yaml.safe_load(open(f"{repo}/{WF}"))["jobs"][job]["steps"], [], {}, None
    for i, s in enumerate(steps, 1):
        n, t, note = s["name"], time.time(), ""
        if n in skip: rows.append([i, n, "held back", 0, ""]); continue
        if n == IDENTITY: result, note = "cannot run here", "asserts the usual CI machine"
        elif "uses" in s:
            u = s["uses"].split("@")[0]
            result, note = ("already done", u) if "upload-artifact" not in u else ("not uploaded to GitHub", "kept in " + tmp)
        elif failed and "always()" not in str(s.get("if", "")): result = "not reached"
        else:
            cmd = 'test "$(pnpm -v)" = 11.15.0 && test "$(node -v)" = v26.13.1' if n == "Use pinned pnpm" else s["run"]
            sub = lambda v: re.sub(r"\$\{\{ steps\.(\w+)\.outcome \}\}", lambda m: outcomes.get(m[1], "skipped"), str(v).replace("${{ runner.temp }}", tmp))
            env = base_env(tmp, sha)
            for k, v in (s.get("env") or {}).items():
                if "secrets." in str(v):
                    if k != "VERCEL_TOKEN": stop(f"unexpected secret {k} in step {n}")
                    v = os.environ.get("VERCEL_TOKEN") or stop("VERCEL_TOKEN is not saved in this environment")
                    env["PATH"] = upload_path(tmp)
                env[k] = {"VERCEL_ORG_ID": ORG, "VERCEL_PROJECT_ID": PROJECT}.get(k) or sub(v)
            if any("${{" in str(v) for v in env.values()) or "${{" in sub(cmd): stop(f"new workflow expression in step {n}: review it first")
            shell = ["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c"] if s.get("shell") == "bash" else ["bash", "-e", "-c"]
            with open(f"{tmp}/{job}-{i:02d}.log", "w") as f:
                rc = subprocess.call(shell + [sub(cmd)], cwd=sub(s.get("working-directory", repo)), env=env, stdout=f, stderr=subprocess.STDOUT)
            result = "passed" if rc == 0 else f"FAILED ({rc})"
            if s.get("id"): outcomes[s["id"]] = "success" if rc == 0 else "failure"
            if rc and not failed: failed = n
        rows.append([i, n, result, round(time.time() - t), note]); print(" | ".join(map(str, rows[-1])), flush=True)
    return rows, failed

def tree(root):
    return {os.path.relpath(os.path.join(d, f), root): hashlib.sha1(open(os.path.join(d, f), "rb").read()).hexdigest() for d, _, fs in os.walk(root) for f in fs}

def check(repo, work):
    sha = commit(repo); os.makedirs(work)
    rows, failed = run_job(repo, work, sha, "verify-site")
    save(work + "/check.json", {"sha": sha, "passed": not failed, "steps": rows})
    print(f"\nWebsite check on {sha}:", "FAILED at " + failed if failed else "passed"); sys.exit(1 if failed else 0)

def checked(repo, work):
    sha = commit(repo); c = load(work + "/check.json")
    if c["sha"] != sha or not c["passed"]: stop("no passing check for this exact commit")
    return sha

def restored(repo, work, name, sha):
    """A fresh folder holding only the checked artifact, as the deploy job gets it from GitHub."""
    tmp = f"{work}/{name}"
    if os.path.exists(tmp): stop(f"{tmp} exists: look at its record before trying again")
    os.makedirs(tmp); subprocess.check_call(["cp", "-R", f"{work}/tammy-vercel-artifact", tmp + "/tammy-vercel-artifact"])
    return tmp

def preview(repo, work):
    sha = checked(repo, work)
    if not os.environ.get("VERCEL_TOKEN"): stop("VERCEL_TOKEN is not saved in this environment")
    tmp = restored(repo, work, "preview", sha)
    steps = [s["name"] for s in yaml.safe_load(open(f"{repo}/{WF}"))["jobs"]["deploy-vercel"]["steps"]]
    cut = steps.index("Deploy the static export to Vercel production with existing access")
    _, failed = run_job(repo, tmp, sha, "deploy-vercel", skip=steps[cut:])
    if failed: stop("the build did not verify: " + failed)
    o = tmp + "/tammy-vercel-output"; local = tree(o + "/.vercel/output")
    env = base_env(tmp, sha); env = {k: v for k, v in env.items() if k in KEEP}
    env.update(CI="true", VERCEL_TELEMETRY_DISABLED="1", VERCEL_ORG_ID=ORG, VERCEL_PROJECT_ID=PROJECT, VERCEL_TOKEN=os.environ["VERCEL_TOKEN"], PATH=upload_path(tmp))
    cli = re.search(r'VERCEL_CLI_VERSION = "([\d.]+)"', open(repo + "/scripts/site-release.mjs").read())[1]
    p = subprocess.run(["npx", "--yes", f"vercel@{cli}", "deploy", "--prebuilt", "--yes", "--format=json"], cwd=o, env=env, capture_output=True, text=True)
    text = p.stdout; red = lambda v: v[-3000:].replace(os.environ["VERCEL_TOKEN"], "[redacted]")
    try: d = json.loads(text[text.index("{"): text.rindex("}") + 1]); d = d.get("deployment") or d
    except ValueError: d = {}
    ok = p.returncode == 0 and d.get("readyState") == "READY" and d.get("target") != "production" and str(d.get("id", "")).startswith("dpl_")
    save(work + "/preview.json", {"sha": sha, "ok": ok, "id": d.get("id"), "url": d.get("url"), "target": d.get("target"), "files": local, **({} if ok else {"stdout": red(p.stdout), "stderr": red(p.stderr)})})
    print("\nPreview:", d.get("id"), d.get("url"), d.get("readyState"), "target", d.get("target") or "preview")
    if not ok: stop("the preview is not confirmed: read preview.json, then the project's deployments")
    print("Next: compare the preview's file list with preview.json (runbook, step 3).")

def production(repo, work):
    sha = checked(repo, work); pre = load(work + "/preview.json")
    if not pre["ok"] or pre["sha"] != sha: stop("no confirmed preview of this exact commit")
    subprocess.check_call(["git", "fetch", "-q", "origin", "master"], cwd=repo)
    if out("git", "rev-parse", "FETCH_HEAD", cwd=repo) != sha: stop("this commit is not the tip of master")
    if stale(repo, work, quiet=True): stop("website runs still wait on master: ask the owner, then clear them (runbook, step 4)")
    tmp = restored(repo, work, "production", sha)
    rows, failed = run_job(repo, tmp, sha, "deploy-vercel")
    rec = tmp + "/tammy-vercel-output/deployment-record.json"; r = load(rec) if os.path.exists(rec) else {}
    save(work + "/production.json", {"sha": sha, "passed": not failed, "steps": rows, "deployment": r.get("deployment_id"), "status": r.get("status")})
    print("\nProduction:", r.get("status"), r.get("deployment_id")); print(open(tmp + "/summary.md").read() if os.path.exists(tmp + "/summary.md") else "")
    if failed: stop(f"{failed}. If it published but a live check failed, go back (runbook, step 6)")

def stale(repo, work, quiet=False):
    runs = []
    for st in ("queued", "pending", "waiting", "in_progress", "requested"):
        raw = out("gh", "api", f"repos/castlemilk/tammy/actions/workflows/tammy-site.yml/runs?branch=master&status={st}&per_page=100", "--jq", ".workflow_runs[]|[.id,.event,.head_sha,.status]|@tsv")
        runs += [l.split("\t") for l in raw.splitlines()]
    for r in runs: print("waiting run:", *r)
    if not runs and not quiet: print("no website run is waiting on master")
    return runs

if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] not in ("check", "preview", "production", "stale"): sys.exit(__doc__)
    repo, work = map(os.path.abspath, sys.argv[2:])
    if work.startswith(repo + os.sep): stop("keep the work folder outside the checkout")
    globals()[sys.argv[1]](repo, work)
