# D02: private historical evidence shadow (internal research only)

This is an offline import bridge, not an executor, model adapter, publication
or formal admission mechanism. Keep the Full6 / Core31 plans, raw replies,
receipts, frozen ballots, historical missing slots and isolation states in
their existing private custody. Do not rerun or change a model here. The tools
do not send any network requests or invoke a Tutor or Judge. No formal R3
qualification, scoring or release gate is changed.

## Source trust and private custody

An independent reviewer/extractor reads the original archived bytes, verifies
their already frozen archive/member/receipt fingerprints, reconciles the exact
case/configuration identity and prepares a sanitized manifest outside the
repository. That reviewer freezes its raw-byte SHA-256 and supplies the digest
through an independent channel. The import operator must compare that digest
to the reviewer's record, not compute a new one from the received manifest to
"make it work." D02 has no trusted embedded anchor and accepts no self-signature.
An archive hash written in a manifest is a reference, not independent evidence
that the source was actually checked. The CLI verifies an externally pinned
source manifest; it does **not** open arbitrary archive paths, authenticate
provider invoices, prove the effective model or validate the historical
semantic votes. A malicious operator replacing the external trusted digest
and manifest together is outside this trust boundary. Only the independent
custodian can change that anchor; preserve old versions rather than overwrite.

Manifest v1 has the exact top-level fields:

- schemaVersion=1, kind="D02_HISTORICAL_SOURCE", sourceRunId, createdAt,
  datasetId, datasetVersion, planCaseCount, scope, groups, rows. Scope carries the frozen original coverage (originalVisible, originalMissing, originalVisibleQuarantined), originalFormalR3, sourceDatasetFreeze reference, exploratoryOnly=true, formalAdmission=false and the original fee context.
- Each group: groupId, tutor (the existing Tutor descriptor), configuration
  (sanitized original requested and observed controls, route, and bounds),
  optional generationSpec only if already proved by source evidence. No
  invented "native default" or projected canonical execution support.
- Each slot: caseId, caseVersion, locale, runIndex (=1), groupId,
  disposition AVAILABLE/QUARANTINED/MISSING, optional original caseHash/messageHash/rubricHash (64 lowercase hex), originalResponseId,
  originalRequestId (nullable; aggregate IDs belong to receipt), responseText,
  responseSha256 (exact UTF-8 text), source (nonempty list of
  {artifact, sha256, member?, memberSha256?}), receipt (nullable, contains
  receiptSha256 when present), cost (nullable, structured preserving currency,
  scope, fee basis and reservations), blindVotes (array of sanitized preserved
  evidence references/ballots), reason. All missing rows retain their evidence
  and cannot assert returned text or response identity. Whitespace-only text is
  invalid; unknown receipt/request ID is not silently filled. AVAILABLE
  requires nonempty text and an original response identity and receipt.
  QUARANTINED may carry text to maintain its digest; it never projects a row.
  No API keys, private prompts, raw payloads, hidden reasoning, or reviewer
  personal identity. Metadata values must be sanitized by the custodian.
- This first bridge supports one frozen dataset, one run index, **every**
  planned dataset case exactly once. Separate model runs use separate manifests;
  separate configurations inside one manifest use separate group IDs. No
  subset manifest may silently replace the original denominator.

## Offline workflow

After building the repository, use the existing CLI. The direct
`dist/src/cli/tutor-history-import.js` entrypoint is equivalent:

    node dist/src/cli/tutorbench.js history-import build --source <private-manifest> --source-sha256 <independent-anchor> --output <new-private-envelope>
    node dist/src/cli/tutorbench.js history-import verify --source <private-manifest> --source-sha256 <independent-anchor> --bundle <private-envelope>

The output must be a new file with an existing parent outside any Git checkout.
The only artifact is an envelope: sourceIndex (all original case identities,
model configurations, dispositions, text digests, receipt/fee/vote evidence),
corpora (per-configuration standard v1 partial external corpora), coverage
(planned, available, quarantined, missing, visible), sourceSha256 and explicit
INTERNAL_RESEARCH_ONLY / formalEligible=false. No raw provider input or
quarantined text is copied into replay; its hash and source reference remain.
Canonical response IDs are derived by the existing library; original upstream
IDs and exact visible-text hashes both remain independent identities.

Both source and envelope raw JSON ingress reject duplicate member names at any
object depth, including names with equivalent JSON escapes. No last-value-wins
interpretation is permitted, even with a matching trusted source digest.

Verify always rederives the exact entire envelope from the independently
anchored source, rejecting missing/changed indices, IDs, texts, groups, totals,
or flags. A recomputed self-hash is not a substitute. Only after this verify
may an operator access a corpus for **offline diagnostic replay**, with the
source index and envelope kept alongside its output. A plain v1 corpus detached
from the envelope is not D02 evidence. Generic core tools intentionally accept
external corpora for exploratory use; their ability to replay a detached JSON
does not certify the D02 source, authorize admission, or recover provider
evidence. The existing core and formal scoring remain unmodified. There is
no automatic import to a formal result or Observatory public view.

The selected projection remains `external` and `partial` even with 48 stored
valid texts, not canonical native collection. If all rows are isolated, there
is no projected corpus. Ordinary offline evaluation uses the existing
dataset/rubrics/RecordedTutor and preserves absent semantic Judge evidence as
unavailable, not a model quality failure. SUB-V1 independent votes and their
original coverage belong to their own reviewed contract; their presence does
not imply canonical Judge calibration. No cost aggregation or cross-currency
conversion occurs here.

## Local verification

`npm run verify` includes tests/history-shadow.test.ts after build; those
tests use synthetic metadata only, an independently supplied *synthetic*
anchor, and the CLI with file-only Node permissions. Actual private archive
verification is separate and must not commit its manifests, receipts or
results to the repository. This intentionally small bridge does not replace
provider native Batch, account/receipt reconciliation, or upstream identity
verification. Those stay at the provider boundary.
