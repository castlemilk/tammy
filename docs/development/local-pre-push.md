# Test the exact branch tip before pushing

Foundation and Web run once each on a pull request update, not again on its
branch push. They still run on pushes to master and on manual dispatch. A
branch without an open PR does not get those automatic checks until it opens
one. The hosted platform and release gates remain authoritative.

For a local check with no persistent configuration, use the repository's pinned
tools, install the frozen workspace dependencies, finish the source commit and
its descriptor-evidence child, then run:

```sh
git -c core.hooksPath=.githooks push origin HEAD:refs/heads/my-feature
```

This per-command override is only for a checkout **without another hook policy**.
If you already have a hooks path, keep it. Call this script from the existing
pre-push chain with the original ref updates on stdin rather than replacing
the other checks. No install step changes Git configuration.

The hook requires a clean worktree at every outgoing branch tip. It runs pinned
toolchain and descriptor verification, lint, the repository test suite (including
Go, packages and desktop), web and website tests once, and checks the tree and
tip again. It stops on error. Use separate worktrees for different tips. Tag
and deletion-only pushes don't exercise a branch. On macOS, the hook resolves
the existing temporary directory to its physical path for packaging fixtures.
Keep the checkout under a private parent, not /tmp: the sandbox tests reject
writable ancestors. Apple silicon builds the offline simulator fixture for Go
tests and a fresh core for web integration. Other targets run the web unit,
gateway, facade and security tests.
Other platforms run portable script tests and the Go, package and desktop
suites instead of invoking macOS plist tools. Git for Windows supplies the
shell; on headless Linux, use a virtual display for Electron. Local checks
cannot substitute for hosted packaged acceptance or Windows 11 release evidence.
