---
name: tutor-benchmark-engineering
description: Plan, implement, verify, review, and deliver TutorBench repository or GitHub mutations. Consult for branch and worktree preflight, CI, merge, release routing, or incident recovery.
---

# TutorBench engineering workflow

Apply the [root instructions](../../../AGENTS.md). Read the owning code,
contracts, tests and phase docs for the scoped behavior. Apply Foundation
restrictions to work in that scope and follow the owning contract for later phases.

## Choose a mode before mutation

| Mode | Entry |
| --- | --- |
| Read-only | Inspect and report. Leave branches, files and remote state untouched. |
| Coordination | For authorized issue, comment, label or other metadata changes, verify repo, resource type and target. This grants no file, merge or workflow-rerun authority. |
| New content | Fetch `origin` and verify the latest `origin/main`. Start a fresh `feature/`, `fix/`, `refactor/` or `chore/` branch at that exact SHA before editing. |
| Existing PR | When asked to continue an open PR, verify its base, ownership, head branch and exact SHA. Continue that branch. |

For content work, verify the selected checkout is attached, clean and free of
unfinished Git operations. Preserve unrelated work, including ignored private
artifacts. Use an independent worktree if the current location is unsafe or
occupied. Never discard WIP or reuse a branch with unknown ownership. For
connector/API file writes, explicitly pass the verified task branch, and check
repository, path, operation and current blob SHA when applicable. Never write
task content to `main`.

### Startup worktree reconciliation

For new content work, reconcile stale disposable worktrees when a safe main
checkout is available. Inspect status, Git operation state and registered
worktrees. Fast-forward a clean, attached main with `git pull --ff-only origin main`
only when this preserves local data. From synchronized main, follow the guarded
audit/apply/audit sequence below. If cleanup is unsafe, leave the worktrees in
place and proceed only from an independent safe checkout.

## Implement and verify

Trace the normal path from scenario through the Tutor adapter and output to
evaluation, result and report. Check runtime validation at the relevant edges.
Preserve deterministic ordering, case failure isolation, criterion diagnostics
and stable privacy-safe errors. Confirm input
and output evidence boundaries, version identities, retry safety and external
effects before changing a shared path. Remote effects can outlive local failure.
Keep changes incremental. Use scoped behavior tests with synthetic fixtures and
preserve valid existing callers. Resolve doc/code discrepancies against the owning contract and evidence.

Use `npm run verify` for runtime and validation-tool changes. For rules-only
changes run structural checks and `git diff --check`. Run additional affected
service, website or package gates from [CI](../../../.github/workflows/ci.yml)
and [contributing guidance](../../../CONTRIBUTING.md). Use the Node version in
[`package.json`](../../../package.json). Classify failures and fix in-scope
regressions without weakening gates. Review the entire diff for scope, privacy,
semantics and generated output before committing.

## Deliver and verify the PR

Use Conventional Commits. Push only the task branch and prefer the GitHub
connector for PR and review metadata. Use local Git for checkout/history and
`gh` for authentication, Actions logs and connector gaps. Open against `main`
using the [PR template](../../../.github/pull_request_template.md). Report the
behavior, compatibility, evidence and residual risks. Bind checks and review
to the exact PR head. Only rerun workflows within authorized scope.

Ordinary scoped work may merge when applicable local gates, required remote
checks and Actions are green, conflicts and blocking reviews are resolved,
the diff is safe and in scope, and the verified head is still current.
Re-read the head immediately before merge and revalidate when it changes.
Honor narrower user instructions and explicit approval boundaries. A worker
with a separate reviewer hands off the head and evidence at READY FOR REVIEW.
Prefer squash when eligible. Never force-push, direct-push main, bypass a gate
or merge unverified changes.

### After merge

Verify the remote merge state, base, reviewed head and merge SHA. Fetch and
fast-forward safe main, confirm it contains the merge and matches
`origin/main`, inspect status and run applicable smoke checks.

For cleanup, run `npm run worktree:audit`. Only for disposable candidates proven
`SAFE_TO_REMOVE`, with local data accounted for, run `npm run worktree:cleanup`
from clean synchronized main and audit again. If the apply set cannot be removed
safely, preserve it. The guard rechecks candidates. Never substitute forced
removal or pruning. Delete only completed task branches proven owned and
unreferenced.

## Accidental mutation

Stop the original task. Record the repo, target, before/after SHAs or state
and affected paths. Apply only the minimum safe recovery, preferably a forward
commit on shared history. Preserve history and evidence. Verify recovery
against the baseline, report the incident and wait for acceptance or new scope.

## Handoff

Report what changed, actual checks and failures, base and task head, PR link
and exact-head remote status. If merged, include the method, merge and final
main SHAs, cleanup and smoke results. Stop at the requested phase.
