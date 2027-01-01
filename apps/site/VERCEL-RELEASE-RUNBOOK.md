# Tammy: Vercel releases for tammy.tax

On 14 November 2026 the owner asked for tammy.tax to move to Vercel. The domain is registered with Vercel and its DNS is Vercel's, so the move needs no nameserver change. Since then Vercel serves `https://tammy.tax`. The ChatGPT Sites project keeps serving its own origin (`https://tammy-accounting.castlemilk.chatgpt.site`) and is the rollback target. The direct Cloudflare Worker on workers.dev is no longer updated by merges.

## Target

| Item | Value |
| --- | --- |
| Vercel team | gamma systems, slug `document-analyser`, ID `team_xE5DMN3hIo8aPqyHNkBybg8r` |
| Project | `tammy-site`, ID `prj_zlt5QLKUW3QrdkrHuHq7wkqVkU4j` |
| Build | `TAMMY_DEPLOY_TARGET=vercel`: vinext static export (`output: "export"`). Every route is prerendered HTML; invoice and quote PDFs are generated in the browser. No server code is deployed |
| Output | Build Output API v3, prebuilt: `.vercel/output/static/` plus `config.json`. Nothing is compiled on Vercel: the project has no Git connection, Git deployments are disabled, and its saved build command deliberately fails. Keep it that way. A release carries its own settings, which apply to that deployment only |
| CLI | `vercel@56.4.1` through `npx`, credentials from the environment only |
| Canonical origin | `https://tammy.tax` since 14 November 2026 (`SITE_ORIGIN` in `lib/site-config.ts`). The desktop app's privacy and support links, its packaging checks and the macOS App Store evidence tooling use it too |

`site-release.mjs vercel-output` copies the verified `dist/client` into `.vercel/output/static`, leaving out hidden build metadata such as `.vite/`, and refuses any byte that differs from `build-provenance.json`. Its `config.json` uses the routes that `vercel build` 56.4.1 generates for `cleanUrls: true` and `trailingSlash: false`: `/x.html`, `/x/` and `/index` redirect with 308, each `x.html` is served at `/x`, `.rsc` payloads are served as `text/x-component`, `/_next/static/*` is cached as immutable, and misses get `404.html` with status 404. The routes live in `VERCEL_ROUTES` in `scripts/site-release.mjs`; change them only with a matching test.

## Release

Commit and attest first, exactly as in [AGENTS.md](../../AGENTS.md): finish source and documentation, commit, run `proto:descriptors:evidence` with `TAMMY_SOURCE_REVISION` set to that commit, commit only the manifest as its immediate child, verify again. The candidate is the evidence commit, pushed to GitHub.

A merge releases nothing. Each release needs the owner's yes, and Vercel charges for at least one minute of build time for every upload: about 1.4 US cents, the preview included.

1. From a clean checkout of master's newest commit, on any Linux computer with the pinned Node and pnpm, run:

   ```sh
   node scripts/site-cloud-release.mjs --output /abs/tammy-release --push
   ```

   It runs every website check, builds the site once, and pushes the finished files to the branch `site-release/<commit>`. It writes `deployment.json`, the whole request to Vercel. Leave out `--push` to check and build only.

2. Send `deployment.json` to Vercel's `create_deployment`, through the Vercel connector. That makes a private preview. Vercel fetches the files at one fixed commit and checks the archive and every file against its SHA-256. It stops on any difference, and otherwise logs `TAMMY_OUTPUT_MATCHES`.
3. Compare the preview with `vercel/.vercel/output/static`: `/`, `/tools`, the pages that changed and a missing page. Vercel adds its own toolbar script to previews.
4. Check that master hasn't moved and no other release is running. Send the same request with `"target": "production"` in `requestBody`.
5. Check tammy.tax the same way, then go through Acceptance below. Delete the `site-release/<commit>` branch.

Record the commit, the deployment ID and the one it replaced. The command needs no key or token: the connector signs in to Vercel as the owner.

If the connector can't be used, a break-glass release with the Vercel CLI needs the owner's say-so and a recorded reason.

From a clean checkout of the candidate, with the pinned toolchain (`mise exec --`):

```sh
node --test scripts/site-release.test.mjs scripts/site-ci.test.mjs
node scripts/site-release.mjs prepare --target vercel --output /abs/tammy-vercel-source
cd /abs/tammy-vercel-source
pnpm install --frozen-lockfile --filter sites-project...
pnpm --dir apps/site typecheck && pnpm --dir apps/site lint && pnpm --dir apps/site test
pnpm --dir apps/site editorial:lint && pnpm --dir apps/site seo:check
pnpm build
node scripts/site-release.mjs verify
node scripts/site-release.mjs vercel-output --output /abs/tammy-vercel-output
VERCEL_ORG_ID=team_xE5DMN3hIo8aPqyHNkBybg8r VERCEL_PROJECT_ID=prj_zlt5QLKUW3QrdkrHuHq7wkqVkU4j \
  node scripts/site-release.mjs vercel-deploy --output /abs/tammy-vercel-output
node scripts/site-release.mjs vercel-verify-live --output /abs/tammy-vercel-output
pnpm --dir apps/site site:preflight -- https://tammy.tax
```

`vercel-verify-live` fetches `/`, `/tools`, `/sitemap.xml` and one hashed script from https://tammy.tax and requires each to match the deployed file byte for byte, retrying for about 30 seconds. It writes `live-verification.json` beside the record. A deployment that is READY but did not take the domain fails here, even though route and canonical checks would pass.

`vercel-deploy` rechecks the static files and routing against the build record and refuses any other file beside the output (the CLI would read a stray `vercel.json`). It then runs `vercel deploy --prebuilt --prod --format=json`. Locally it uses the signed-in Vercel CLI session; in GitHub Actions it requires `VERCEL_TOKEN`. It never takes a token as an argument and never logs in, and the CLI receives only an allowlist of environment variables (path, home, temp, locale, proxy and npm settings, plus the three `VERCEL_` values), so other tokens and the variables the CLI uses to detect AI agents never reach it. `npx` fetches the exact `vercel@56.4.1` from npm; it is not in the lockfile.

It writes `deployment-record.json` beside the output. The record is `published` only when the CLI's JSON reports a deployment ID, a `*.vercel.app` URL, `readyState: READY` and `target: production`. Anything else, including a CLI failure, is `outcome-uncertain` with the last 4,000 characters of CLI output kept (any token redacted). An existing record blocks a second attempt; inspect the project's deployments (`vercel ls tammy-site --scope document-analyser`) before retrying.

A production deployment moves every production domain of the project, including tammy.tax, at once.

## Acceptance

After each release, check the deployment URL and `https://tammy.tax` with sample data only:

- Every page in `public/sitemap.xml`, `/tools`, `/blog`, `/privacy`, `/support`, `sitemap.xml`, `robots.txt`, `llms.txt` and `rss.xml` return 200; a missing route returns 404; `/tools.html` and `/tools/` redirect to `/tools`.
- Real invoice and quote PDF downloads, changed and downloaded again, carry the changed data.
- The landing page at desktop and phone widths, no sideways scroll at 320px, no console errors.
- `pnpm --dir apps/site site:preflight -- https://tammy.tax` passes: every page's canonical, the sitemap and robots.txt use `https://tammy.tax`, with no redirect off the host.

## Domain and rollback

`tammy.tax` and `www.tammy.tax` are attached to the project; `www` redirects to the apex with 308. Vercel issues the certificate (the zone's CAA records allow Let's Encrypt).

Before the move, the apex had two A records pointing to the Sites custom hostname on Cloudflare: `172.66.3.26` and `162.159.143.30`, TTL 60. Removing them let the zone's default Vercel ALIAS serve the apex. The `_cf-custom-hostname` and `_openai-site-verification` TXT records stay, so the Sites hostname can be restored.

To roll back to Sites:

```sh
vercel dns add tammy.tax @ A 172.66.3.26 --scope document-analyser
vercel dns add tammy.tax @ A 162.159.143.30 --scope document-analyser
```

To roll back to an earlier Vercel release instead, promote its deployment: `vercel promote <deployment-url> --scope document-analyser`.

## Checks on pull requests

The **Tammy website** workflow checks a pull request on the Cuttlefish lane with the same build that a release publishes. It starts nothing on a merge and holds no credentials. Until this changed, a `deploy-vercel` job released every merge to master. The repository secret `VERCEL_TOKEN` and the variables `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` were only for that job.

## App Store evidence

After a deployment that changes `PRIVACY.md` or the origin, record it as App Store public-site evidence from a clean checkout of master. The recorder needs the `deployment-record.json` and `live-verification.json` that `vercel-deploy` and `vercel-verify-live` write, so make that release with the break-glass commands above, on a computer that can reach tammy.tax:

```sh
mise exec -- node scripts/check-public-site.mjs --origin https://tammy.tax --record-vercel-deployment /abs/tammy-vercel-output/deployment-record.json
```

It requires the `live-verification.json` beside it (proof that tammy.tax served that deployment's exact bytes), the `tammy-site` project, the `castlemilk/tammy` repository and a deployed commit on the checked-out branch. It then re-runs the three-route check, takes `policySha256` from `PRIVACY.md` at the deployed commit (which must equal the working tree's), writes `docs/release/public-site/deployments/<dpl id>.json` and points `current.json` at it; a retry after a partial write resumes. Commit those two files with descriptor attestation. Deployments made before this recorder existed have no `deployed_at` and cannot be recorded.

Until the record exists, `current.json` is a `pending-deployment` pointer and every App Store release command stops with `MACOS_PUBLIC_SITE_PENDING`. Later site deployments that leave `PRIVACY.md` and the origin unchanged do not need a new record.

Owner steps outside the repository: verify the `tammy.tax` Domain property in Google Search Console and submit `https://tammy.tax/sitemap.xml`, and set the App Store Connect privacy and support URLs to tammy.tax (see [the App Store runbook](../../docs/release/macos-app-store.md)).

