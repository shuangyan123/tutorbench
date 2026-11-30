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

The following launch commands document the future entry points. P0 acceptance uses the mock calibration route. Both paid entry points check the provider lock before accessing credentials.

```powershell
node dist/src/cli/premium.js judge-calibrate --live @pilotInputs --config $p1Config --out $p1Dir
python -X utf8 -I tools/pq01/score_judges.py score "$packet/gold" "$p1Dir/raw" --plan "$p1Dir/plan.json" --out "$p1Dir/score.json"
node dist/src/cli/premium.js run --live @pilotInputs --config $p2Config --p1-evidence $p1Dir --out $p2Dir
```

P1 exclusively creates its output directory. A stop preserves the raw files already written. A completed live collection writes a digest of the emitted raw files into the operator's separate local receipt directory. P2 verifies that receipt on the same account, binds the current plan, and runs the scorer again on the original raw files. A report on its own cannot start P2. This trust boundary assumes the operating-system account, checkout and local custody directory are controlled by the operator. The local receipt attests collection by this runner, without implying a provider-signed revision.

P2 reserves each request against a serial batch ledger covering all three roles. Rejected or ambiguous dispatched calls retain a conservative charge. A confirmed undispatched request is released. Resuming a budget stop requires an explicit increase with `--top-up` within the phase cap. An interrupted paid operation keeps the existing inflight guard. Reconcile uncertain provider charges before recovery.

## Budget decision

The proposed caps are USD 5 for P1 and USD 25 for P2. At 8,192 output tokens, the P1 output allowance for one repair on every ballot is USD 5.88. The P2 design allowance for output alone is USD 91.72 at the registered rates. These allowances are stress scenarios. The preflight also reports a wider envelope including input, transport attempts and student rewrites. Actual spend depends on the responses and the budget stop can interrupt either phase. No quota, free credits or cache hits are assumed to guarantee completion.

MiniMax-M3 always uses temperature 1 and has no effective High selector on its OpenAI-compatible endpoint. The protocol requires Judge temperature 0. Qwen4-Max's Singapore implicit-cache read price requires console evidence. The current lock blocks paid dispatch on these two items. Any user-approved change to the Judge protocol or panel requires a new version before collection.
