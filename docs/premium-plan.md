# Premium plan v1

Build with Node 24 and run from the checkout root. Use synthetic materials for this example.

```powershell
npm run build
node dist/src/cli/premium.js plan --target run --config examples/premium/config.json --cards examples/premium/cards --tape examples/premium/tape.json --out runs/plan-demo --output plan.json
```

[Example](../examples/premium/premium-plan.v1.example.json) · [Type, runtime schema and isPremiumPlan](../src/premium/plan-contract.ts).
Validate the parsed object before displaying it. Never execute a command obtained from an untrusted file.

## Scope and exit

* Use one explicit target, `run` or `calibrate`. Supply the replay command's config, cards, tape and optional card-id, judge-prompts and out (default runs/premium). Calibration accepts student-tape or live-student, expectations, phase, probes, repeated probe-id, diagnostic-budget-id, checker, calibration and repeated report/review where applicable. No rejudge, live pilot, P1, recovery or top-up prediction. No checker subprocess, provider construction, dispatch or key lookup. Hybrid student plans are static and require the existing authorized launcher.
* Write UTF-8 JSON to an existing parent outside the cards, calibration and output trees. Use a dedicated file. Only an existing valid single-link plan can be replaced. Avoid concurrent writers. No missing run directory is created. The output file is the only intended write.
* Zero exit means no known blocker. `partial` has unchecked conditions. `ready` means offline preparation only. `blocked` exits 1 with safe stage/code entries. Invalid config or missing inputs can leave identity null and lists empty. Syntax, unsupported target, unsafe input/output paths or a write failure can exit nonzero without a new file. Check the invocation result before using a previously written plan. Plans are limited to 100,000 positions to bound memory.
* `command.argv` preserves target arguments and excludes the two plan options. Unsupported operations omit unsafe arguments. PowerShell text is for Windows PowerShell 5.1 native argument passing only. For ambiguous quoting use argv. Blocked, unknown-ledger and hybrid plans omit pasteable text. Paths can themselves be private. Keep plans local and never pass secrets as arguments.
* Config SHA-256 covers original UTF-8 source after CRLF to LF normalization, including whitespace. Material pins retain their existing rules. Git HEAD comes from the working directory. The example was generated at the development base. Fixed inputs, HEAD, working directory and observed ledger give stable JSON, without a clock.

## Reading state

The planner uses the runner's logical order, identity, panel selection and restart traversal. A job has one tutor or probe. New positions use the logical ID. Restart positions identify their immediate predecessor. A blocked plan, skipped position or unknown next ID has null effectiveRunId. Complete means the runner skips the position, including terminal errors. It carries no verdict. Counts refer to positions, never attempts.

The read-only SQLite transaction reads sorted bindings and batches plus the selected batch's original records and appended scores. snapshotIdentity hashes that logical projection, excluding the separate filesystem observations. The current Store uses rollback journals. Busy, unreadable, inconsistent snapshots and WAL or journal sidecars can yield unavailable with null spend and unknown positions. A missing database has no committed spend. Inflight is observed separately. An unresolved marker blocks planning and is never cleared. A committed marker is reported. Files and the database may change between observations. The snapshot provides no lease or concurrency guarantee. Existing version and budget bindings are checked in memory. Prior checker results, dependent series order and identity for G3/G4, conditional tape frames and live conditions are explicitly unchecked where applicable.

## Calls and money

Rows cover remaining positions once, including the next budget restart, excluding future restarts. Count either logical generations or transport attempts, never both. For M tutor turns there are at most 3M tutor and 9(M−1) student generations, or nine student generations for a probe. Evaluation adds two per selected judge including repair. Replay retries mock non-dispatch up to maxOfflineAttempts (default one). Live student transport allows up to four attempts. Simulated rows represent no paid requests.

The estimate uses 65,536 assumed UTF-8 bytes per attempt. Session uses half the bytes rounded up or, for student inference, bytes plus 32 tokens per message including system. Rows expose assumed message counts and configured output limits. Rates use the larger of input and cache write prices without a hit discount. Per-attempt reservations and sums follow nano-USD rounding. Generated histories and actual usage are unknown. An estimated sum on either side of the budget leaves withinBudget null. Unknown money stays null. A bounded zero is possible with no remaining jobs. False indicates a known budget stop or overrun. True requires demonstrably covered work. Batch spend includes superseded records. Shared spend, when applicable, includes batch spend. Do not add the two. reserveUsd is displayed without deduction. The default hard cap is 1.25 times budgetUsd. It constrains budget changes and reports threshold crossings. Neither it nor a plan guarantees a vendor bill, authorizes execution, or establishes a score.
