# Local SBR readiness

Tammy separates local accounting, the deterministic SBR simulator, and externally authorised EVTE work. The simulator is visibly synthetic and network-disabled. It is useful for local machine-credential lifecycle and transport-state tests, but it is not ATO approval or conformance evidence. There is no production SBR path and no BAS submit or lodge action.

The desktop app reaches SBR readiness only through the allowlisted sbr module on `window.conveyor`. Streams and events are disabled. A native machine-credential selection returns an opaque single-use handle to the app; the selected path and any security-scoped bookmark stay in Electron main and expire if they are not consumed. This local boundary does not complete DSP registration, ATO/SBR production transport, service conformance, or approval.

All commands run from the repository root. Fresh ordinary accounting supports macOS arm64 and
Windows x64. SBR simulator, doctor, registration, and evidence scenarios require macOS arm64.

## Bootstrap once

```sh
mise install
mise exec -- task setup
```

## Scenario: run accounting in a clean local workspace

```sh
mise exec -- task dev:accounting:fresh
```

Complete setup, recovery-code confirmation, unlock, and named-user sign-in in the app. This scenario uses a new isolated Electron user-data root and prints the retained root after exit. It does not delete or alter the persistent development workspace.

## Scenario: exercise synthetic SBR readiness

```sh
mise exec -- task dev:sbr:simulator
mise exec -- task sbr:doctor
mise exec -- task test:sbr
mise exec -- task package:e2e
```

The simulator uses fixed test identity and credential material and cannot select an EVTE or production endpoint. Simulator and doctor launches carry explicit main-process authority and display `SIMULATOR — NOT FOR ATO LODGMENT` for the entire session. Doctor first prints the static EVTE preflight, then launches an isolated simulator; after normal workspace unlock and sign-in it opens `/settings/sbr?doctor=1` to inspect authenticated, redacted readiness.

The macOS helper targets macOS 14. Each ordinary build verifies two identical builds and ad-hoc signatures, then signs a simulator-only profile binding those exact helper bytes. SDK and linker metadata may differ across build hosts, so generated profiles live with the ignored build resources; committed profile fixtures and the embedded public trust root stay unchanged. The build also checks the generated profile through the native verifier. EVTE still requires its separately issued signed inputs.

`test:sbr` first verifies and builds its authenticated SQLCipher resource, so it is runnable after bootstrap from a clean checkout. It then owns the local helper race tests, core SBR and tagged SQLCipher integration graph, schemas, desktop surfaces, policy coverage, process/result checks, and contracts. The signed Keychain integration and native security-bookmark host remain separate opt-in tests: both fail closed until their external signing inputs exist. They are not silently skipped or treated as proof by `test:sbr`.

Only a clean packaged E2E result is packaged evidence; an interactive launch is a development smoke. Generate and then consume evidence in order:

```sh
mise exec -- task package:e2e
mise exec -- task evidence:sbr
```

`evidence:sbr` does not rerun the packaged journey. It accepts no input arguments and consumes only `.tmp/sbr-e2e/latest/result.json` when it is a mode-0600 `PASSED` record for the exact current Git revision. It writes a mode-0600 redacted bundle beside that result and rejects stale, malformed, insecure, or symlinked input.

## Offline BAS service review (proposal, not access)

The [BAS review fixture](../../test/fixtures/sbr/bas-review-v1.json) records the four proposed
interaction IDs, service URIs and wire actions from [#74](https://github.com/castlemilk/tammy/issues/74).
URIs are identifiers, not destinations. The unsigned example models a self-reporting business.
Its two synthetic service IDs, dates, approval states and release names are test data, not an
enrolment decision. The fixture cannot be installed as a registration manifest.

Run both checks from a checkout with trusted parent directories on macOS (not under `/tmp`):

```sh
go test -count=1 ./services/core/internal/sbrprofile -run '^TestBASReviewFixture$'
node --test --test-name-pattern='BAS proposal' scripts/sbr-registration-schema.test.mjs
```

At a fixed clock, Go and Node check the same canonical manifest digest and v1 readiness outcomes.
**Readiness is not action authority.** PRE checks for at least one approved enrolment; POST checks
all services *listed*. With only AS listed, neither detects the missing LDG prerequisite. A stale
review or OSF still in review blocks both. No pre-conformance exception is assumed.

The Node test separately checks the proposed action mapping. Each synthetic artefact is a compact
UTF-8 JSON array of interaction ID, service ID, service URI, wire action, message pattern, taxonomy
and release. Its SHA-256 is a test vector, **not** an official XSD digest or a signing format.
Replacing Validate with Submit must fail even if those actions eventually share a request schema.

Before any external test, resolve LDG authority and product scope, reconcile the registry with the
issued AS release (including Validate and event-only responses), and pin effective dates, actual
artefact hashes, declarations and transport requirements. The [October inventory](tax-specifications-inventory-2026-10-24.md)
is historical evidence only. This review changes no trust gate, endpoint, helper or simulator.

## Scenario: review the external registration handoff

```sh
mise exec -- task sbr:registration:check
```

This command checks the exact fixed installed signed-input locations below. Missing inputs produce the static repository-owned external handoff checklist. Present inputs are size, type, permission, and symlink checked, then their schemas, hashes, cross-bindings, expiry, and signatures are validated by the registration authenticator. A blocked check emits bounded redacted JSON and exits non-zero; missing inputs report `EVTE_SIGNED_INPUTS_REQUIRED`, so automation cannot mistake the result for approval. It accepts no credential, password, TOTP, Product ID, endpoint URL, environment override, or arbitrary path and does not launch EVTE.

The checker validates installed signed inputs only at these repository-owned locations:

- `config/sbr/evte/sbr-profile-v1.json`
- `config/sbr/evte/sbr-profile-v1.sig`
- `config/sbr/evte/sbr-component-v1.json`
- `config/sbr/evte/sbr-registration-v1.json`
- `config/sbr/evte/sbr-registration-v1.sig`
- `config/sbr/evte/sbr-endpoint-profile-v1.json`

Before any EVTE launch, complete and retain this external registration checklist:

- DSP registration is approved and has its external reference and decision dates.
- Product registration is approved for the intended product and service scope.
- The OSF assessment is approved for the applicable category.
- The ATO-approved credential component licence is approved, and the component target and version match macOS arm64.
- EVTE access is approved and current.
- The signed endpoint profile is current and bound by hash to the registration and runtime profiles.
- Each required service enrolment is approved for its exact service and release artefacts.
- Service-specific conformance state and retained results are current; passed conformance is distinct from pre-conformance readiness.
- An independent review approves the signed manifest and records the reviewer and approval time.
- Every expiry and revalidation date is current.
- The redacted evidence export is retained for registration or conformance review without credentials, Product IDs, raw tax identifiers, or workspace data.

`mise exec -- task dev:sbr:evte` remains blocked until all externally issued, signed inputs are installed and accepted. Actual component integration is the next separately approved plan after issuance; repository examples and local simulator evidence cannot enable it.

After those prerequisites exist, the intended operator sequence is:

```sh
mise exec -- task sbr:registration:check
mise exec -- task dev:sbr:evte
mise exec -- task evidence:sbr
```

EVTE is non-production. The sequence does not connect the current BAS draft to SBR and cannot lodge or submit it.

## Handle a real RAM machine credential safely

Launch EVTE only after signed readiness passes. Then sign in normally and perform import, inspect, unlock-for-use, replace, and remove in Settings → SBR.

1. Select the credential with Tammy's native file chooser. Do not use a Task argument or a terminal path. The app receives only the opaque machine-credential handle, never the selected filesystem path or bookmark.
2. Enter the credential password and fresh TOTP only in Tammy. Task accepts no live credential.
3. Continue commits the import; there is no pre-import preview or separate accept step. After commit, confirm the machine-credential state and displayed fingerprint. The redacted status shows safe issuer, serial, creation and expiry dates, component version, and fingerprint. The screen does not expose the credential ABN or credential bytes.
4. The core validates the binding against the authenticated installation, workspace, organisation, and independently verified ABN and rejects a mismatch before credential use.
5. Remove or replace it only through the authenticated in-app action; reimport is required after moving to another machine or restoring a workspace.

Never copy the credential bytes, credential password, TOTP secret, or Product ID into the repository, terminal, environment variables, command arguments, logs, evidence, backups, or cloud storage. The credential never leaves this Mac, is stored outside the accounting workspace, and is not included in workspace backups. If the secure OS store is unavailable, credential operations fail closed while ordinary accounting remains available.

The developer's own RAM credential proves neither Tammy DSP/product registration nor authority to transact. The in-app Product ID controls remain hidden and fail closed until the separately reviewed, signed EVTE registration binds an exact product and service scope; use them only after that gate passes.
