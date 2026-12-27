# Release tammy.tax from a cloud session

Runs the checks and the release of `.github/workflows/tammy-site.yml` on a cloud computer when no CI machine is available. Nothing is built on Vercel: only the finished, checked build is uploaded. This folder holds no secret.

State on 27 December 2026: the whole sequence was rehearsed on master `e13b402e` with stand-ins for Vercel and tammy.tax. The real upload and the way back haven't been tried from a cloud computer yet.

## Needs

- A cloud environment with full network access and `VERCEL_TOKEN` saved in it by the owner. Never ask for its value, print it or pass it as an argument.
- The Vercel team and project IDs are in `VERCEL-RELEASE-RUNBOOK.md` and in the script. They aren't secret.
- `tammy_release.py`, kept outside the release checkout. It reads the steps from the workflow and runs them as written. It never cancels a run and never rolls back.

## Where to stop

1. **Before anything:** both calculators must be in master. If the sole trader calculator (#119) isn't merged yet, wait. Don't release one without the other.
2. **After the preview:** stop, and ask the owner in the session's own conversation before the production release and before cancelling any waiting run. Name each run by ID and commit. Go on only after a clear yes to both.
3. **At any failure:** stop and say which step failed. Never skip, edit or loosen a check.

## 0. Set up

```sh
mkdir -p ~/node && cd ~/node
A=$(uname -m | sed 's/x86_64/x64/;s/aarch64/arm64/'); F=node-v26.13.1-linux-$A.tar.xz
curl -sSO https://nodejs.org/dist/v26.13.1/$F
curl -sS https://nodejs.org/dist/v26.13.1/SHASUMS256.txt | grep " $F\$" | sha256sum -c && tar xf $F
export PATH=~/node/node-v26.13.1-linux-$A/bin:$PATH
npm install --global corepack@0.36.0 && corepack enable pnpm && corepack prepare pnpm@11.15.0 --activate
[ -n "$VERCEL_TOKEN" ] && echo "token is saved" || echo "token is missing"   # never echo the value
python3 -c 'import yaml' && ls /opt/node22/bin/npx                            # both are needed
```

The release checkout is a clean clone at the tip of master, not this branch:

```sh
git clone --depth 1 --branch master https://github.com/castlemilk/tammy ~/tammy-release
cd ~/tammy-release && git rev-parse HEAD
ls apps/site/app/tools/pay-calculator apps/site/app/tools/sole-trader-tax-calculator   # both, or wait
```

Below, `SCRIPT` is the script's path and `WORK` is a new folder outside the checkout, such as `~/work-<short commit>`.

## 1. Check (about a minute)

`python3 SCRIPT check ~/tammy-release WORK`

Runs every step of `verify-site`: tests, audits, three builds, provenance and bundles. No step can see the token.

## 2. Private preview

`python3 SCRIPT preview ~/tammy-release WORK`

Verifies the bundle again as the deploy job does, then uploads the finished build with the pinned Vercel CLI, `--prebuilt` and without `--prod`. The preview needs a Vercel sign-in to open. The result is in `WORK/preview.json`.

## 3. Look at the preview, then stop and ask

- **Exact build:** list the deployment's files, with the Vercel connector's `list_deployment_files` where there is one. Each `uid` is the file's SHA-1. Drop the leading `src/.vercel/output/` and compare every path and hash with `files` in `preview.json`. All must match, with none missing or extra.
- **Pages:** open `/`, `/tools/pay-calculator` and `/tools/sole-trader-tax-calculator` on the preview.
- **Waiting runs:** `python3 SCRIPT stale ~/tammy-release WORK` lists them.
- If a look isn't possible, say so rather than calling it done.

Then stop and ask, as "Where to stop" says.

## 4. Clear waiting runs (after the yes)

Each merge to master queues a "Tammy website" run. If its machine comes back later, that run publishes its own, possibly older, build. So before a cloud release:

- **queued or pending:** cancel the runs named in the yes, one by one: `gh api -X POST repos/castlemilk/tammy/actions/runs/<id>/cancel`. List again.
- **in progress:** don't cancel and don't release. Let it finish, then look again.

`production` refuses to start while a run waits. List once more after the release.

## 5. Production (after the yes)

First note the current production deployment, from the Vercel project.

`python3 SCRIPT production ~/tammy-release WORK`

Needs a passing check and a confirmed preview of the same commit, which must still be the tip of master. If master has moved, start again from step 0. It runs the `deploy-vercel` job's own steps on the same checked build: hashes, `vercel-deploy`, `vercel-verify-live` (tammy.tax serves these exact bytes) and `live-site-preflight` (routes, canonicals, sitemap). Then open both calculators and download one invoice PDF on tammy.tax.

Never run it twice. If the record says `outcome-uncertain`, look at the project's deployments first.

## 6. Go back

Use promote rather than rollback: after a Vercel rollback, later releases don't take the domain until something is promoted. Going back is the owner's decision too, unless they agreed to it beforehand.

In `WORK/production/tammy-vercel-output`, with `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` set and Node 22 first on PATH:

`npx --yes vercel@56.4.1 promote <previous dpl_ ID> --yes`

The Vercel connector's `request_promote` and the Promote button on the old deployment do the same. Then check that tammy.tax serves the old build.

## What differs from CI

- **Install:** the normal frozen install runs unchanged. If it can't reach buf.build, stop. Don't trim the lockfile for a release.
- **Machine identity step:** it only asserts the usual CI machine, so it can't run here. The script records that and never counts it as passed.
- **Uploads to GitHub:** not done. The bundle stays in `WORK` and is verified again before each upload.
- **Proxy:** vercel 56.4.1 can't use a proxy under Node 26, but can under Node 22. Behind a proxy the script runs only the Vercel CLI on `/opt/node22` (or `UPLOAD_NODE_BIN`). Checks and builds stay on 26.13.1.
- **workers.dev copy:** not updated by this route. It isn't tammy.tax.
- **AGENTS.md:** a release outside CI needs the owner's say-so and a recorded reason. Put both in the session's final report, with the commit, the deployment ID and the check results.
