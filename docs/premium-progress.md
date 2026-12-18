# Premium progress v1

After `npm run build`, opt in on ordinary run or calibrate. Example for Windows PowerShell 5.1 with synthetic replay materials:

```powershell
node dist/src/cli/premium.js run --workbench --config examples/premium/config.json --cards examples/premium/cards --tape examples/premium/tape.json --out runs/observed
```

Use one executor per output root and batch. The flag is rejected for locked live evaluation, pilot commands and rejudge. Without it there is no progress I/O or stop polling. The plan command does not emit this flag. Existing launcher, budget, inflight, authorization and recovery conditions still apply.

## Stop and resume

An operator can create the empty file `<out>/stop/<batchId>` before or during the invocation. Create its parent first. Only the operator or helper removes it. Core checks after acquiring the job transaction, skipping existing terminal positions and handling pre-existing stops, before starting a fresh job. A marker arriving after that check applies at the next pending position. The current job finishes normally, including repairs, scoring and charges. A marker after the last job leaves a natural completion intact.

Core exports and closes normally. In workbench mode only, stdout includes stopReason. operator_stop exits zero and the batch remains resumable. A zero exit alone establishes neither completion nor success. Operator status and progress events stay out of the record, batch and ledger. The [N9-A attribution contract](../tools/premium-dashboard/N9-A.zh-CN.md) uses the same invocationId in separate SQLite tables for run and calibration. Each original and its ownership link commit together, even without progress I/O. Older originals remain unattributed. Remove the marker and repeat the same command with identical materials, batch identity, code revision and applicable authorization. Never retry an uncertain request based on progress. No automatic top-up, rollback of cost or clearance of unresolved inflight occurs.

## File and reader contract

[Example with two invocations](../examples/premium/premium-progress.v1.example.jsonl) · [Type and isPremiumProgressEvent](../src/premium/progress.ts).

Read `<out>/progress/<batchId>.jsonl` as append-only UTF-8. Frame on LF and accept CRLF. Buffer any unterminated final bytes across reads. Never present a trailing fragment as an event. Validate each complete line with JSON.parse and isPremiumProgressEvent, and verify the expected batchId. Ignore malformed lines while reporting a gap. A subsequent writer separates a torn tail with LF before appending.

Group by invocationId in file order. Require one batch_start with seq 1 and then consecutive seq, constant jobsTotal and matching job_start/job_end pairs. Flag missing, repeated, out-of-order, unmatched or post-terminal events. A new invocation resets seq and establishes a new baseline from committed rows. Its at timestamps are UTC ISO strings. Use seq for ordering. Batch timestamps and invocation IDs belong only to this stream.

| Event | Meaning |
| --- | --- |
| batch_start | Committed baseline after initialization and recovery checks |
| job_start | Actual attempt about to enter runJob, with pre-job counts |
| job_end | Successful transaction commit, actual record status and post-job counts |
| batch_stop | operator_stop if pending work was prevented, otherwise an existing runner stop reason |
| batch_end | Natural completion with status complete |

logicalRunId identifies the position. runId identifies this attempt and restartOf, when present, the immediate predecessor. Skips emit no job events. jobsDone counts terminal positions under the runner's skip rule, including terminal error, needs_review and student_invalid. A restartable budget interruption stays pending. Historical attempts count once per position. spentUsd sums committed estimated batch charges including superseded records. Optional sharedSpentUsd includes the batch and its group. Unknown money is null. Neither value establishes actual billing.

Progress is best effort. Snapshot and append failures emit a generic stderr diagnostic without triggering a retry. Rollback can leave an unmatched start. A crash after commit can lose job_end. An exception can leave no terminal event. Consult the ledger and existing recovery procedures before any decision. The stream offers no scheduling, authorization, billing or scoring guarantees.
