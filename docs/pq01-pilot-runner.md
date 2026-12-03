# PQ-01 Pilot Runner

The pilot evaluates one frozen simulated student in two languages. The CLI reads the private Draft 2 packet and card bundle from outside Git. The model identities, dated tariff sources, covered cache tiers, output limit and unresolved provider settings are in `src/premium/pq01-p1-v4.lock.json`. Model IDs with alias-level evidence are recorded at that level. Separate user authorization is required for each paid phase.

## Frozen inputs

The SHA-256 pins bind the original bytes of the student freeze, gold manifest, bilingual rubric and preregistration. Each gold file is verified before dispatch. The scorer's hash, both assembled Judge prompt hashes and complete panel identities are written into the private score plan. The lock supplies the subsequently selected model roster and supersedes the Draft 2 engineering hold. J1–J8 and the draft's teaching content retain their original values. H4 T3 and H5 T5 are visible in the report by language, field and judge. The English fake-understanding count 4/10 pools G2 (3/5) and G4 (1/5). Chinese G4 was 5/5. Probe-only behaviours retain partial coverage.

## Offline reproduction

Use Node 24, Python 3, the repository root, a new private output directory and the model configs from the private review package. Build first with `npm ci` and `npm run build`. The offline acceptance workflow uses local ballots and a credential-free child environment.

```text
python -X utf8 -I tools/pq01/offline_acceptance.py --packet <draft2-dir> --cards <frozen-cards> --config <p1.config.json> --work <new-private-work-dir>
node tools/pq01/replay-g4.mjs <frozen-cards> <original-tutor-tape> <original-g4.config.json> <original-ledger-records-dir>
```

R6 replays both orchestration paths against the original complete request hashes. It compares serialized HTTP bodies across paths, exercises the student HTTP builder with a mock transport and checks all attempts, transcript entries and end states against the archive. Wire bytes from the original network exchange were unavailable. The original archive and local tutor identity key stay in private custody. Only the tutor-key commitment is provided to reviewers.

## Phase entry points

For PowerShell, set these parameters to private files. The two budget-preflight commands only read local inputs.

```powershell
$pilotInputs = @('--card-id', 'pq-01-quadratic-roots', '--cards', $cards,
  '--gold', "$packet/gold", '--judge-prompts', "$packet/judge-prompts/premium-judge-rubric.v1.draft.md",
  '--freeze', "$packet/preregistration/pq01-v1.2.2-pro-high-freeze.json",
  '--preregistration', "$packet/preregistration/pq01-pilot-preregistration.draft.json")
node dist/src/cli/premium.js pilot-preflight @pilotInputs --phase P1 --config $p1Config
node dist/src/cli/premium.js pilot-preflight @pilotInputs --phase P2 --config $p2Config
```

Formal P1 uses the existing Windows PowerShell 5.1 task launcher and SecretStore. The offline verification path checks the exact checkout, material hashes, serialized matrix and budget. Live dispatch requires a separately granted one-shot ticket and `--p1-authorization` bound to the config, full plan, matrix, target run directory and action. The launcher only scores and archives P1. The previous v3 run is closed.

P1 exclusively creates its output directory. Each reservation is committed to the private SQLite journal before dispatch, and known usage settles against the frozen tariffs. An ambiguous charge keeps its reservation. Completed sample files are immutable. A handled stop preserves its current summary and any partial evidence. Only full collection creates `raw/batch.json`.

Each scheduled slot has one first request and at most one content repair after a finished, safely readable response fails the original ballot parser or validator. The repair keeps the user JSON unchanged and appends the fixed instruction to the system message. A charged length stop exhausts that slot without a content repair. Invalid output stays local to the affected Judge for that sample, and the other seats continue under the unchanged matrix. The batch stops on privacy, safety, authorization, identity, budget, receipt usage or ledger invariants. The supported transport stop requires a separately authorized same-budget continuation on the exact ledger snapshot. It replays earlier charges and results and can append one recovery to the interrupted attempt. No new v4 consent can reopen the old v3 exception. A budget stop, J6 terminal stop or unsettled reservation cannot be resumed with the formal launcher.

P1 v5 uses 1,200-second HTTP and 1,230-second worker deadlines for Mistral. Qwen and MiniMax retain 600 and 630 seconds. The connection deadline stays at 10 seconds. Transport diagnostics retain an allowlisted stage and cause. Confirmed pre-dispatch connection failures and HTTP 429 retain the existing bounded retry behavior, at most four attempts per request, with the existing Retry-After ceiling. Other uncertain transport errors stop the batch. Known nondispatch releases its reserve. A 429 without definitive billing evidence keeps its conservative reservation. All attempts keep their individual ledger rows.

After each sample closes, the runner checks whether J6 can still pass even if every remaining panel is perfect. A seat requires 44/46 valid ballots, all 26 critical panels must be complete, and 19/20 other panels must be complete. A proven impossibility ends collection with a separate `j6_unreachable` explanation and `CANNOT_CHECK` for the incomplete formal result.

A completed live collection writes a digest of the emitted raw files into the operator's separate local receipt directory. P2 verifies that receipt on the same account, binds the current plan, and runs the scorer again on the original raw files. A report on its own cannot start P2. This trust boundary assumes the operating-system account, checkout and local custody directory are controlled by the operator. The local receipt attests collection by this runner, without implying a provider-signed revision.

P2 reserves each request against a serial batch ledger covering all three roles. Rejected or ambiguous dispatched calls retain a conservative charge. A confirmed undispatched request is released. Resuming a budget stop requires an explicit increase with `--top-up` within the phase cap. An interrupted paid operation keeps the existing inflight guard. Reconcile uncertain provider charges before recovery.

## Version and approval

Execution configuration `pq01-official-paygo-20261203-v4` and Judge contract `pq01-p1-judge-params-v4` continue to pin the wire requests. The [P1 v5 execution contract](pq01-p1-v5-contract.md) separately pins syntax acceptance and transport. The formal P1 candidate cap is USD 22 and is subject to separate approval. The offline preflight computes the normal and stress reservation for each exact first request and its eligible repair, and shows the repeated-transport envelopes. It applies the same per-attempt stress bound used by live dispatch. [Formal contract and gate mapping](pq01-p1-v4-contract.md).

P2 remains a later phase. Its custody check requires a complete matching live P1 plan, matrix, original response evidence and a fresh scorer result. Synthetic PASS and a standalone report cannot qualify.
