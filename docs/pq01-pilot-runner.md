# PQ-01 Pilot Runner

The pilot evaluates one frozen simulated student in two languages. The CLI reads the private Draft 2 packet and card bundle from outside Git. The model identities, dated tariff sources, covered cache tiers, output limit and unresolved provider settings are in `src/premium/pq01.lock.json`. Model IDs with alias-level evidence are recorded at that level. Separate user authorization is required for each paid phase.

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

The following commands document the runner entry points. P0 acceptance uses the mock calibration route. Use the prepared Windows PowerShell 5.1 task with the existing local SecretStore and explicit one-shot consent for an authorized P1. Its verify-only mode checks the exact checkout, materials and budget in a credential-free environment. The task saves the score report and review archive after a completed or handled stop.

```powershell
node dist/src/cli/premium.js judge-calibrate --live @pilotInputs --config $p1Config --out $p1Dir
python -X utf8 -I tools/pq01/score_judges.py score "$packet/gold" "$p1Dir/raw" --plan "$p1Dir/plan.json" --out "$p1Dir/score.json"
node dist/src/cli/premium.js run --live @pilotInputs --config $p2Config --p1-evidence $p1Dir --out $p2Dir
```

P1 exclusively creates its output directory. The private SQLite journal saves each reservation before dispatch and each settled call with its usable response or failure. Completed sample files remain immutable. Stops save a separate numbered partial result and a current stop summary. Only full collection creates `raw/batch.json`.

Resume a stopped P1 with the same command, same directory and an explicit `--resume`. Resumption replays the saved request hashes, responses and charges locally, including evidence rejected during ballot validation. A transport stop permits one explicit recovery of the interrupted call. An ambiguous charge keeps the full reservation, and a second transport failure on that call ends recovery. The formal P1 configuration fixes the cumulative budget and hard cap at USD 5. Generic mock tests exercise `--resume --top-up`, below that cap. A stale in-flight marker or unsettled reservation blocks dispatch pending reconciliation. Keep the journal and partial files for review.

A completed live collection writes a digest of the emitted raw files into the operator's separate local receipt directory. P2 verifies that receipt on the same account, binds the current plan, and runs the scorer again on the original raw files. A report on its own cannot start P2. This trust boundary assumes the operating-system account, checkout and local custody directory are controlled by the operator. The local receipt attests collection by this runner, without implying a provider-signed revision.

P2 reserves each request against a serial batch ledger covering all three roles. Rejected or ambiguous dispatched calls retain a conservative charge. A confirmed undispatched request is released. Resuming a budget stop requires an explicit increase with `--top-up` within the phase cap. An interrupted paid operation keeps the existing inflight guard. Reconcile uncertain provider charges before recovery.

## Budget decision

The proposed caps are USD 5 for P1 and USD 25 for P2. P1 preflight serializes all 46 transcripts through each of the three Judge adapters. It reports request sizes and the reservation for all 138 initial ballots with no cache discount and the full 8,192-token output budget. The separate pressure figures model repairs and transport retries. The all-repair output allowance is USD 5.88 for P1. P2's output-only design allowance is USD 91.72. Real spend depends on the responses, retries and paid-phase authorization.

The batch stops after a Tutor, Student or Judge identity drift or an observed Tutor/Judge output-cap violation. Each reported truncation keeps the provider stop reason, token evidence and charge. A truncated Tutor reply ends the dialogue. A truncated Judge reply is ineligible as a ballot, including when its visible text parses as JSON. Reasoning and visible counts are reported when the provider exposes a usable token breakdown.

Judge contract v2 pins the parameters per provider. Qwen4-Max and Mistral Large 4 request temperature 0 and High. Following explicit operator approval on 2026-12-01 after independent review of PR #441 at b8bc537, MiniMax M3 uses the vendor's documented native temperature 1. The OpenAI-compatible adapter sends `thinking.type: adaptive`, uses `max_completion_tokens`, and omits the ignored temperature field. Receipts identify this as a provider declaration. P2 requires the v2 plan and scoring receipt. Paid P1 remains a separate user-authorized launch.

Alibaba Cloud points to its console for the region-specific Qwen4-Max implicit-cache tariff. The adapter records observed hit and miss counts. The proposed Singapore accounting uses standard input pricing for cached input while the rate is unknown. Affected calls carry `costEstimated: true` and `costReconciliation: "pending"`. Bill reconciliation requires the actual tariff.

See [provider contract evidence](pq01-provider-contract-evidence.md) for the public sources and the limits of offline verification.
