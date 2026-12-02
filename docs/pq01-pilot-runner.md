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

The following commands document the runner entry points. P0 acceptance uses the mock calibration route. Use the v3 Windows PowerShell 5.1 task with the existing local SecretStore and explicit one-shot consent for an authorized P1. The v2 launcher is superseded. Its verify-only mode checks the exact checkout, materials and budget in a credential-free environment. The task saves the score report and review archive after a completed or handled stop.

```powershell
node dist/src/cli/premium.js judge-calibrate --live @pilotInputs --config $p1Config --out $p1Dir
python -X utf8 -I tools/pq01/score_judges.py score "$packet/gold" "$p1Dir/raw" --plan "$p1Dir/plan.json" --out "$p1Dir/score.json"
node dist/src/cli/premium.js run --live @pilotInputs --config $p2Config --p1-evidence $p1Dir --out $p2Dir
```

P1 exclusively creates its output directory. The private SQLite journal saves each reservation before dispatch and each settled call with its usable response or failure. Completed sample files remain immutable. Stops save a separate numbered partial result and a current stop summary. Only full collection creates `raw/batch.json`.

Resume a stopped P1 with the same command, same directory and an explicit `--resume`. Resumption replays the saved request hashes, responses and charges locally, including evidence rejected during ballot validation. A transport stop permits one ordinary recovery of the interrupted call. An ambiguous charge keeps the full reservation, and a second transport failure exhausts ordinary recovery. The formal P1 configuration fixes the cumulative budget and hard cap at USD 5. Generic mock tests exercise `--resume --top-up`, below that cap. A stale in-flight marker or unsettled reservation blocks dispatch pending reconciliation. Keep the journal and partial files for review.

## P1 Judge transport and separately authorized Mistral recovery

All three P1 Judges use a 600-second overall HTTP deadline and a 630-second worker deadline. DNS, TCP and TLS share a 10-second connection deadline. The one-shot HTTPS transport avoids the stock Fetch dispatcher's 300-second header and body-idle timers. The transport setting stays outside the frozen request and v3 plan. The P2 transport policy stays as previously configured. The outer launcher waits for its worker to exit. Upstream or intermediary deadlines may still expire sooner. Failure receipts distinguish connection, TLS, waiting for headers, reading the body and worker failure. Cause codes are allowlisted. Unclassified failures in other Fetch routes keep a general pre-response label. [Mistral reasoning](https://docs.mistral.ai/inference/conversations/reasoning), [Undici client timeouts](https://undici.nodejs.org/api/Client), [Node HTTPS](https://nodejs.org/download/release/v24.21.0/docs/api/https.html)

An exhausted Mistral transport chain may receive one additional recovery under a separate, task-specific approval. The recovery launcher binds the one-shot task ID, terminal call number, request hash and exact stopped SQLite digest. The runner verifies the original plan and batch identity, both recorded failures, the terminal position and the same USD 5 cap before allowing the additional dispatch. It appends the task receipt to the new reservation with a link to the terminal failure. Historical rows, ballot repairs and reservations are replayed. A used grant, changed snapshot or a failure of the additional dispatch cannot authorize another attempt. Keep the original run directory and use the updated pinned launcher for this approval.

A completed live collection writes a digest of the emitted raw files into the operator's separate local receipt directory. P2 verifies that receipt on the same account, binds the current plan, and runs the scorer again on the original raw files. A report on its own cannot start P2. This trust boundary assumes the operating-system account, checkout and local custody directory are controlled by the operator. The local receipt attests collection by this runner, without implying a provider-signed revision.

P2 reserves each request against a serial batch ledger covering all three roles. Rejected or ambiguous dispatched calls retain a conservative charge. A confirmed undispatched request is released. Resuming a budget stop requires an explicit increase with `--top-up` within the phase cap. An interrupted paid operation keeps the existing inflight guard. Reconcile uncertain provider charges before recovery.

## Budget decision

The hard caps are USD 5 for P1 and USD 25 for P2. P1 serializes each of the 46 transcripts through all three Judge adapters. The 138 initial ballots reserve USD 4.318893286 with full 8,192-token output and no cache discount, leaving USD 0.681106714. If every ballot uses its single repair, the output allowance alone is USD 5.925132786. The ledger can stop before a repair when its reservation no longer fits.

P2 covers 24 dialogues. A turn-cap single pass has at most 15 Tutor calls and 14 Student calls per dialogue, plus 24 initial ballots per Judge. At 3,000 input and 1,000 combined output tokens per call, the modelled total is about USD 10.65. At 8,000 input and 4,096 output tokens it is about USD 36.89. The design's maximum-output allowance alone is about USD 48.72 before repairs. Preflight also reports a theoretical stress envelope including transport retries, content repairs, discarded attempts and higher context tariffs. The ledger retains its per-request reservation and hard stop. Any remaining work after a stop stays unrun unless later explicitly authorized within the phase cap.

The batch stops on identity drift or a reported Tutor or Judge output-cap violation. Truncation preserves the provider stop reason, usage and charge. A truncated Tutor reply ends the dialogue. A truncated Judge reply is ineligible as a ballot even if its visible text parses as JSON.

Execution configuration `pq01-official-paygo-20261202-v3` binds all model routes, exact prices and fixed currency conversion. Judge contract `pq01-draft2-provider-params-v3` preserves the approved MiniMax native temperature 1 and adaptive exception. Qianwen and Mistral request temperature 0 and High. Receipts include the execution version and official route, including the provider-declared MiniMax sampling value in the Judge parameter receipt. A v3 live P1 plan, raw evidence and local collection receipt are required for P2. A synthetic PASS or a caller-supplied PASS report cannot qualify P2.

See [provider contract evidence](pq01-provider-contract-evidence.md) for endpoint, tariff and output-accounting evidence. The local P1 launcher only performs P1 collection, scoring and archiving.
