# TutorBench agent instructions

## Product boundary

TutorBench independently evaluates a `TutorUnderTest`. Keep Review Workspace
internals, Electron and Dexie out. Keep provider transport and metadata at
the adapter/provider edge.
Keep evaluator-only references, scoring material and Judge evidence outside
Tutor-visible inputs.

## Benchmark integrity

- Investigate failures. Preserve cases, thresholds and assertions when fixing CI
  or model results. Never skip failures, retune answers to fit a model or add
  model-specific exceptions. Change a case or rubric only with independent
  evidence of a defect and explain why the revision measures the intended behavior.
- Review version, provenance and comparability before changing dataset, rubric,
  prompt, evaluator, Judge, scoring, leakage, critical-failure or Human Reference
  semantics. Preserve frozen evidence, fingerprints and historical results under
  their recorded identities. Never rewrite them to make a check pass.
- Limit claims to the observed construct and coverage. String and keyword
  checks are proxies. Teaching-quality claims, learner outcomes, and independent
  expert judgment each require their own evidence. Preserve `CANNOT_CHECK`,
  `PARTIAL COVERAGE`, abstentions, errors, denominators and confirmed signals
  under the owning protocol. Never invent evidence, reviewer identities,
  qualification, test results or completion.

## Data and privacy

Commit only synthetic, public, properly licensed or reviewed anonymized
material. Keep secrets, identifiable records, production data, private prompts,
raw provider payloads and hidden reasoning out of Git and shared outputs.
Keep raw payloads, credentials and hidden reasoning out of benchmark results.
Keep sealed evidence and reviewer identities in their authorized custody boundary.
Use authorized ignored local data or separate private storage for restricted inputs.

## Authorization and workflow

- Scope work to the requested phase in the [roadmap](docs/roadmap.md). Require
  explicit task authorization for paid or live calls, recharges or use of
  frozen budgets, purchases, releases or public deployment, first publication
  of real benchmark evidence, calibration or validity claims, public intake or
  real reviewer campaigns, destructive changes to important data, production
  credential, permission or security-policy changes, and changes to
  methodology, scoring policy or product direction.
- Keep the [English Charter](CHARTER.md) and [Chinese Charter](CHARTER.zh-CN.md)
  equally authoritative and follow their governance principles. Benchmark changes
  require their own evidence. Changing Charter text, draft number, dates or status
  requires the founder's explicit approval, synchronized editions, append-only
  history, real approval/revision dates and human review of semantic alignment.
- Read the [engineering Skill](.agents/skills/tutor-benchmark-engineering/SKILL.md)
  before repository or GitHub mutations. Keep read-only tasks read-only and
  preserve user work. Bind new writes to a fresh branch from verified
  `origin/main`, or bind an authorized PR continuation to its verified head.
  Ordinary scoped delivery includes eligible merge. Honor explicit stop points.

## Read for the task

- Benchmark behavior and evidence: [contributing and version review](CONTRIBUTING.md),
  [measurement claims](docs/measurement-claim-specification.md),
  [scoring provenance](docs/scoring-provenance.md) and
  [signal availability](docs/statistics-evidence-semantics.md).
- Research design, review and custody: [research promotion](docs/research-promotion-policy-v0.1.md),
  [Human Reference](docs/human-reference-calibration.md) and
  [research archive](archive/README.md).
- For phase-specific contracts, design decisions, teaching principles and
  runbooks, start with the [documentation index](docs/README.md) and the
  [roadmap](docs/roadmap.md). Load only the relevant sources.
