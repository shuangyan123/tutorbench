# DM-001 dependency review · 2026-12-14

The baseline is [c5dc247](https://github.com/shuangyan123/tutorbench/commit/c5dc247c153087b032539650072b82fcd377939b).
Use the two lockfiles at that commit to reproduce the old npm trees. Use separate checkouts,
Node distributions and temporary directories. On Windows, set TEMP and TMP outside any
Git repository and set CHROME_PATH to Chrome. Keep real ledgers and private inputs out of both.

## Decisions

| Component | Before | Decision | Reason and verification |
| --- | --- | --- | --- |
| Node and bundled npm | 24.21.0 / 11.19.0 | UPGRADE 24.24.0 / 11.21.3 | [Security release](https://nodejs.org/en/blog/release/v24.24.0) includes TLS and public key fixes. Exercise HTTPS adapters offline, both builds, packaging, and Windows PowerShell. Keep the public Node 24 engine range. |
| SQLite in Node | 3.53.4 | UPGRADE 3.54.1 | Read synthetic old records and run stop, lock, reconciliation and recovery tests. No schema change. |
| Service jose | 6.2.19 | UPGRADE 6.3.1 | [Key resolver isolation](https://github.com/panva/jose/releases/tag/v6.3.1) applies at the remote JWKS boundary. Run OIDC claims, malformed token and service tests. No claim that a specific exploit was reachable. |
| pg / @types/pg | 8.23.1 | KEEP | Current matched pair. Require PostgreSQL 16 migration, concurrency, TLS, backup and restore tests. |
| @types/node | 24.19.4 | UPGRADE 24.19.5 in both trees | Keep declarations on the runtime major. Check both tsconfigs and emitted package. |
| eslint / typescript-eslint | 10.16.0 / 8.74.0 | UPGRADE 10.17.0 / 8.75.0 | [Scope analysis](https://github.com/eslint/eslint/releases/tag/v10.17.0) and [filename casing](https://github.com/typescript-eslint/typescript-eslint/releases/tag/v8.75.0). Lint without rule changes. The new scope dependency drops esrecurse and its types. |
| @eslint/js | 10.0.1 | KEEP | Current recommended configuration, used by eslint.config.mjs. |
| TypeScript | 6.0.3 | KEEP | 7.0.2 exceeds the [supported parser range](https://typescript-eslint.io/users/dependency-versions/). Compare diagnostics, declarations and package smoke before any major migration. |
| Auth0 SPA | 2.31.0 | KEEP | Current browser bundle with MIT notice. Check offline PKCE, fixed assets and no source map. The root transitive jose is distinct from the service dependency. |
| OpenAI | 7.71.0 | KEEP | Preserve exact optional peer and consumer conflict behavior. [7.74.0](https://github.com/openai/openai-node/releases/tag/v7.74.0) adds unused session and retry features. |
| Google GenAI | 3.7.0 | KEEP | The example uses generateContent and one attempt. [3.9.0](https://github.com/googleapis/js-genai/releases/tag/v3.9.0) adds unused audio and caching options. Retest request shape, error mapping and retry policy offline. |

## Supply chain and reproducibility

- Both npm trees use lockfile v3. Compare npm ls --all, npm outdated --all, npm audit and
  npm audit signatures for each prefix. The root has no required production dependencies.
  The portal ships the Auth0 production bundle. Keep install hooks disabled during Docker builds.
  Track deprecated node-domexception through fetch-blob upstream without forcing a major override.
- The [baseline CI](https://github.com/shuangyan123/tutorbench/actions/runs/49268102199)
  already resolved the Node image to the digest now shared by both build stages.
  Review the digest against the official Node 24 Bookworm image at each security release.
  The base digest predates [Bookworm security updates](https://security-tracker.debian.org/tracker/)
  for glibc, zlib, libzstd, PAM and util-linux. Refresh only the affected installed packages
  through signed APT indexes before either stage. The resolved patches can change on rebuild.
  Use a clean build to refresh this layer and compare the CI package list with the security
  archive. Retire the extra layer once the base contains the fixes.
  A pinned image receives no automatic base fixes. Rebuild and check the OS package log,
  non-root user, production dependency set, migrations and probes before advancing.
  postgres:16 and the runner labels still float. Record their resolved versions from each CI run.
- All 29 workflows use commit-pinned actions. Keep CodeQL init and analyze together.
  Two research audit workflows retain Node 24.21.0 for comparability. Isolate these jobs
  and validate any runtime change against their source checks before adopting it.
  Preserve each study's Python environment. SymPy, mpmath, Math-Verify with ANTLR and PDF tools
  have different consumers. Runner Python and indirect wheel versions can drift.
  Capture platform-specific wheel hashes in a new environment before future replay.
- Browser gates use Chrome via CDP. Optional share-card and Observatory regeneration also
  needs Playwright with its browser. The WebP path can use sharp. Fonts, Blender and video
  assets have separate authoring environments. The normal site build consumes checked-in assets.

## Verification and rollback

Run npm ci at the root and with --prefix services/community-review-service, then npm run verify.
Run the remaining CI jobs including test:community-review-service, test:package, test:website,
browser and worktree tests. The provider-free benchmark must preserve all 48 judge_unavailable
outcomes. An unavailable score provides no evidence of learning outcomes.
For the research checks use the matching isolated environments and run the existing tests
under scripts/research. Never point integration tests at an existing database.

Rollback by reverting the affected commit groups, restoring each manifest and lockfile together,
then reinstalling from the corresponding locks. Keep both the old and new runtime distributions
isolated. Reverting a security patch reopens its exposure. Prefer a corrected patch for deployed
systems. No migration, publication, deployment or change to historical evidence is part of this review.
