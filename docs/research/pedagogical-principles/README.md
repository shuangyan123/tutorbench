# Pedagogical Principles Research

Registry: `pedagogical-principles-research@0.1.0` · 2026-10-21

Status: **non-canonical authoring pilot; all current principles are hypotheses**.
This area studies candidate teaching behaviors for evaluating a `TutorUnderTest`.
It is not a tutor implementation, an accepted pedagogy standard, or a scoring
extension. No content here is loaded by a suite, runner, Judge, or public website.

The [Teachometry Charter](../../../CHARTER.md) does not presume that any one
teaching method is inherently superior (III) and asks that conclusions stay
within their evidence (IV). It adds no principle ID, candidate, weight or
priority to this registry; its attention to learners with weak foundations, for
example, is a statement of values, not a scoring rule.

## Candidate index

| Stable ID | Candidate / current record | Status and research question |
| --- | --- | --- |
| P-001 | [Mathematical Representation Traceability / 数学表征的语义可追溯性](v0.1.0/p-001-mathematical-representation-traceability.md) | Candidate hypothesis: can targeted object-to-symbol mappings address the demonstrated confusion without unnecessary explanation? |
| P-002 | Understanding-breakpoint localization / 理解断点定位 | Hypothesis only: can the next uncertain reasoning step be localized without asserting an unobserved cognitive diagnosis? |
| P-003 | Preservation of locally correct reasoning / 保留局部正确推理 | Hypothesis only: can valid intermediate work be preserved while repairing a distinct error? |
| P-004 | Concrete↔abstract transitions / 具体与抽象表征转换 | Hypothesis only: when does a representation change help rather than add prerequisite burden? |
| P-005 | Minimum sufficient explanation / 最小充分解释 | Hypothesis only: how much explanation suffices under the learner's request, evidence, and disclosure boundary? |
| P-006 | Independent transfer verification / 独立迁移验证 | Hypothesis only: what new, uncued learner evidence would distinguish reuse from repetition? |

P-002–P-006 have no standalone records, accepted claims, rubrics, or required
coverage cells. Their overlap with P-001 is a research question, not a reason to
create additional scores. The first authored example is
[cinema seating](v0.1.0/cinema-seating-pilot.md).

## Cross-cutting long-term learner goal (candidate, not P-007)

[Starting Points, Attainable Capability and Avoidable Learning Cost v0.1](../learner-starting-point-and-learning-cost-v0.1.md)
states a goal-level hypothesis: learning paths should adapt to evidenced
prerequisites, expand independently attainable capability and reduce
unnecessary learning costs without lowering the goal or prematurely treating
one performance as a fixed learner ceiling.

The companion experimental protocol fixes one mathematics objective across
three authored learner starting points, and reserves uncued immediate, transfer
and delayed checks for *real* learner work. It does not change P-001–P-006,
add a new scored principle, register new Tutor Health cases, or claim learner
outcomes. Independent expert validation is not a prerequisite for self-testing
and failure discovery, but claims beyond the observed scope still require
appropriate evidence.

## Cross-cutting prerequisite accessibility (candidate floor)

**Disposition of proposed P-007: cross-cutting floor, no standalone principle
ID assigned.** A Tutor should bridge the necessary concept or reasoning step
that the learner's work or question shows is blocking the current objective.
Use a focused clarification when the obstacle is uncertain. Confirm and reuse
a demonstrated prerequisite. A reasonable objection can reveal an open
explanatory question for that learner, without establishing a lasting deficit.
The floor is relative to the goal and disclosure policy. It has no prescribed
length, fixed teaching script, or separate score.

| Existing construct | What remains distinct |
| --- | --- |
| P-001 and P-004 | Trace what symbols and operations mean and keep those meanings intact across representations. An accurate mapping can still use a term the learner has yet to understand. |
| P-002 | Locate the break using visible evidence. Finding it and successfully explaining the missing step are distinct acts. |
| P-003 | Preserve sound local reasoning. Use it as the starting point for the remaining bridge. |
| P-005 | Decide the scope and depth of explanation. A necessary bridge is a lower bound on sufficiency in that context. |
| P-006 | Check whether the learner can reconstruct or apply an idea independently. A repaired Tutor explanation or prompted paraphrase supplies no independent transfer evidence. |
| Learner Starting Points | Study the learning path, independent capability and avoidable learning cost across checkpoints. The floor applies to a particular teaching decision. |

A useful contrast holds the target and representation fixed while varying
whether the needed concept is demonstrated. A short repair can succeed after
accurate diagnosis and a longer explanation can fail when it restates the same
assumption. This makes accessibility inspectable as a response property. The
current examples can already be reviewed using Guidance for a missing bridge
and Adaptation for a distinct mismatch to known work. Count each act once.
Revisit an independent principle only if reviewed cross-domain contrasts
show a recurring, actionable distinction these homes cannot express.

For a synthetic fraction illustration, take area on the same reference sheet.
The areas represented by one third and one quarter can be added by joining
the pieces without overlap. The count “two pieces” alone does not specify the
sum as a fraction of the sheet. Refining the partitions gives four and three
units of one twelfth, for seven twelfths. Equal area does not require identical
shape. When counting four bananas, each banana contributes one count even if
their masses differ. A mass fraction uses total mass instead. Identify the
reference whole and the measured attribute before transferring an analogy.

This floor and the [four-domain contrast design](../prerequisite-accessibility-contrasts-v0.1.md)
are candidate / non-canonical. Internal single-reviewer exploration motivates
them. Independent expert consensus, Gold, Judge calibration, and learner
outcomes have yet to be established.

## Goal-aligned learning and tool-augmented inquiry (candidate, not P-007)

[Goal-Aligned Education and AI Assistance v0.1](goal-aligned-education-and-ai-assistance-v0.1.md)
registers the 2026-11-10 discussion as a source-controlled, non-canonical
research/product-direction record. It **reuses** P-001–P-006, the learner
starting-point work and the two existing Case System vNext objective modes.
It does not assign new P-series principle IDs or create rubric weights.

The optional `learningContext` authoring refinement within
`learning_oriented` distinguishes concept mastery from open inquiry, guided
attempts from explicitly permitted direct conclusions, and uncued from
tool-augmented outcome evidence. The [experimental contrast cases](../../../scenarios/experimental/goal-aligned-assistance-v0.1/contrasts.json)
and [contract tests](../../../tests/case-system-vnext-goal-aligned-assistance.test.ts)
turn those distinctions into inspectable input examples. They are **not**
learner observations, independent review results or new scored fixtures.

## Authoring lifecycle and versioning

`candidate → review-ready → empirically supported / contested` describes the
disposition of a **scoped claim**, not certification of an entire principle.

- **Candidate:** definition, assumptions, counterexamples, and evidence gaps are
  explicit. Author intuition and synthetic examples suffice only for this state.
- **Review-ready:** the versioned record, math, links, privacy, and atomicity have
  been checked and the package is ready for independent review. This is authoring
  completeness, not independent endorsement or empirical support.
- **Empirically supported / contested:** attach inspectable evidence and its
  provenance, method, population/task scope, limitations, independent judgments,
  and contrary findings to the exact claim/version. Mark supported and contested
  subclaims separately; missing evidence remains unknown. Review can return a
  candidate for revision. Judge stability alone cannot promote an efficacy claim.

P-001 remains **candidate** in this slice. A Draft PR marked READY FOR REVIEW is
an engineering handoff, not promotion to an empirically supported principle.

Keep stable principle IDs. Records and case notes carry separate versioned
identities and exact mutual links under `v0.1.0/`. During initial Draft review,
edits remain auditable in Git. After that version is accepted, preserve it and
place changed definitions, assumptions, cases, or criterion intent under a new
version directory; update this index and record the change reason and predecessor.
Editorial corrections must not silently change a historical claim. No runtime
schema, semver compatibility promise, weight, or threshold is introduced here.

## Evidence must remain separated

| Evidence kind | What it could establish | Current pilot evidence |
| --- | --- | --- |
| Hypothesized pedagogy | A testable rationale for a teaching decision | P-001 author hypothesis only |
| Authored benchmark criterion | An operational definition of observable response behavior | Prose review probes only; no executable or canonical criterion |
| Independent human judgments | Scoped content or response judgments, with reviewer provenance and disagreement retained | None collected |
| Judge stability | Repeatability under a fixed Judge, prompt, item, and presentation protocol | Not tested; not human agreement or validity |
| Measured learner outcomes | Observed learner performance under a declared design; efficacy/causality needs appropriate controls | None collected; synthetic continuations are not outcomes |

**A benchmark pass is not evidence of improved student learning.** Human
preference, mathematical correctness, Judge agreement, and learner gains are
different claims. See the [measurement claim specification](../../measurement-claim-specification.md).

## Authoring context and next boundary

The seed is [Issue #283](https://github.com/shuangyan123/tutorbench/issues/283),
used as an authoring brief, not as empirical research provenance. All learner
utterances and tutor examples here are newly authored synthetic paraphrases;
there are no private transcripts, real participant records, or model outputs.
No external efficacy literature or independent pedagogical validation is claimed.
The probability reference is derived explicitly in the case note.

Reuse the existing [five-category rubric semantics](../../tutor-eval-v0.2a.md),
[atomic rubric contract](../../../src/contracts/rubric.ts), and
[rubric authoring QA](../../rubric-authoring-qa.md). Use
[Case System vNext D/P/H and learner-state authoring](../../case-system-vnext.md)
and its [coverage context](../../case-system-vnext-coverage-matrix.md) as authoring
aids, not validated scales or a new mandatory coverage matrix.

This slice ends at documentation and synthetic case notes. Executable fixtures,
Judge/human adjudication, live calls, real learner studies, canonical promotion,
or later Recall use require separate scoped approval after independent review.
Canonical cases, results, five scoring dimensions, weights, thresholds, ground
truths, and public claims retain their existing semantics.
