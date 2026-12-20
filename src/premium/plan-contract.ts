import { logicalRunId } from "./batch.js";
import { amount, bool, choices, id, integer, invalid, language, list, nullable, positive, shape, str, unique, type Reader } from "./schema.js";
import { dollars, sumUsd, type Role } from "./provider.js";

const run: Reader<string> = (v, f) => /^run-[a-f0-9]{64}$/u.test(str(v, f)) ? String(v) : invalid(f);
const digest: Reader<string> = (v, f) => /^sha256:[a-f0-9]{64}$/u.test(str(v, f)) ? String(v) : invalid(f);
const model = shape({ id, provider: id, developer: id, requestedModel: id, pinnedVersion: id });
const issue = shape({ code: str, stage: str });
const usd = nullable(amount);
const job = shape({ runId: run, effectiveRunId: nullable(run), restartOf: nullable(run),
  cardId: id, lang: language, repeatIndex: positive, tutorId: nullable(id), probeId: nullable(id),
  state: choices("new", "complete", "restart", "unknown") });
const read = shape({
  schema: choices("tutorbench.premium-plan"), schemaVersion: (v): 1 => v === 1 ? 1 : invalid("version"),
  generatedBy: shape({ command: choices("premium plan"), gitCommit: nullable(str) }),
  target: choices("run", "calibrate"), mode: choices("offline_replay", "hybrid_calibration"),
  batchId: nullable(id), kind: nullable(choices("evaluation", "calibration", "calibration-probe")), configSha256: nullable(digest),
  cards: list(shape({ id, version: id, contentHash: digest })), languages: list(language), repeats: nullable(positive),
  tutors: list(model), student: nullable(model), judges: list(model), alternates: list(model),
  panels: list(shape({ tutorId: id, judgeIds: list(id) })),
  jobs: list(job), counts: shape({ jobs: integer, new: integer, complete: integer, restart: integer, unknown: integer }),
  ledger: shape({ status: choices("absent","read_only","unavailable"), snapshotIdentity: nullable(digest),
    batchStatus: nullable(str), spentUsd: usd, sharedSpentUsd: usd }),
  callUpperBound: list(shape({ role: choices("tutor","student","judge"), model: id,
    unit: choices("logical_generation","transport_attempt"), simulated: bool, scope: choices("remaining"),
    calls: nullable(integer), basis: str, reservationUsdPerAttempt: usd, assumedMessages: integer, outputTokens: positive })),
  costEnvelopeUsd: shape({ status: choices("bounded","estimated","unknown"), total: usd,
    byRole: shape({ tutor: usd, student: usd, judge: usd }), basis: str }),
  budget: shape({ budgetUsd: usd, reserveUsd: usd, hardCapUsd: usd, spentUsd: usd, sharedSpentUsd: usd, withinBudget: nullable(bool) }),
  blockers: list(issue), warnings: list(issue), unchecked: list(issue), status: choices("ready","partial","blocked"),
  command: shape({ argv: list(str), powershell: nullable(str), executionRequiresAuthorization: bool }),
});
export type PremiumPlan = ReturnType<typeof read>;

// 仅投影 Helper 本次计划。未检查的未来费用、科研资格和双侧对照不能升级为通过。
export function preflight(plan: PremiumPlan | null, runnable: boolean) {
  const blocked = plan?.status === "blocked";
  const materialFailure = plan?.blockers.some(b => ["config", "materials", "batch", "tape"].includes(b.stage) ||
    b.code === "version_drift");
  const budgetFailure = plan?.budget.withinBudget === false || plan?.blockers.some(b => /budget|unknown_cost/u.test(b.code));
  const pinFailure = plan?.blockers.some(b => b.code === "pinnedVersion");
  return { schemaVersion: "0.1", checks: {
    plan: !plan ? "unknown" : blocked ? "blocked" : plan.warnings.length || plan.unchecked.length ? "warning" : "pass",
    materials: materialFailure ? "blocked" : !plan || blocked || plan.ledger.status === "unavailable" ? "unknown" : "pass",
    modelPins: pinFailure ? "blocked" : !plan?.student || blocked ? "unknown" : "pass",
    casePins: !plan?.cards.length ? "unknown" : materialFailure ? "blocked" : "pass",
    budget: budgetFailure ? "blocked" : plan?.budget.withinBudget === true ? "pass" : "unknown",
    authorization: runnable && plan?.mode === "offline_replay" && !blocked &&
      !plan.command.executionRequiresAuthorization ? "pass" : "blocked",
    comparison: "unknown", qualification: "unknown",
  } } as const;
}

export function isPremiumPlan(value: unknown): value is PremiumPlan {
  try {
    const p = read(value, "plan");
    const { jobs, counts, ledger, budget, costEnvelopeUsd: cost, command } = p;
    const blocked = p.status === "blocked";
    if ((p.generatedBy.gitCommit !== null && !/^[0-9a-f]{40,64}$/u.test(p.generatedBy.gitCommit)) ||
        command.argv[0] !== "node" || command.argv[1] !== "dist/src/cli/premium.js" ||
        blocked !== !!p.blockers.length || (p.status === "ready" && (counts.unknown || p.unchecked.length)) ||
        command.executionRequiresAuthorization !== (p.mode === "hybrid_calibration") ||
        ((blocked || command.executionRequiresAuthorization) && command.powershell !== null) ||
        command.argv[2] !== p.target || counts.jobs !== jobs.length) return false;
    if (!blocked && (!jobs.length || !p.batchId || !p.student || !p.kind || !p.repeats || !p.configSha256 || !p.generatedBy.gitCommit)) return false;
    unique(p.languages, "languages");
    unique(p.cards.map(c => c.id), "cards");
    unique(jobs.map(j => j.runId), "jobs");
    unique(jobs.flatMap(j => j.effectiveRunId ?? []), "effective");
    unique(jobs.map(j => JSON.stringify([j.cardId,j.lang,j.tutorId,j.probeId,j.repeatIndex])), "position");
    for (const state of ["new","complete","restart","unknown"] as const)
      if (counts[state] !== jobs.filter(j => j.state === state).length) return false;
    for (const j of jobs) {
      if (!p.batchId || j.runId !== logicalRunId(p.batchId, j.cardId, j.lang, j.probeId ?? j.tutorId!, j.repeatIndex) ||
          !p.languages.includes(j.lang) || !p.cards.some(c => c.id === j.cardId) || j.repeatIndex > (p.repeats ?? 0) ||
          !!j.probeId !== (p.kind === "calibration-probe") || !!j.probeId === !!j.tutorId ||
          (j.tutorId && !p.tutors.some(t => t.id === j.tutorId)) ||
          (j.state === "restart") !== !!j.restartOf ||
          (j.state === "new" && j.effectiveRunId !== (blocked ? null : j.runId)) ||
          (j.state === "restart" && (!!j.effectiveRunId === blocked || j.effectiveRunId === j.restartOf)) ||
          (["unknown","complete"].includes(j.state) && j.effectiveRunId !== null)) return false;
    }
    if (jobs.length) {
      const seats = p.kind === "calibration-probe" ? new Set(jobs.map(j => j.probeId)).size : p.tutors.length;
      if (jobs.length !== seats * p.cards.length * p.languages.length * (p.repeats ?? 0)) return false;
      unique([...p.tutors,...p.judges,...p.alternates,p.student!].map(m => m.id), "models");
      unique(p.panels.map(row => row.tutorId), "panels");
      if (p.panels.length !== (p.kind === "evaluation" ? seats : 0)) return false;
      for (const row of p.panels) {
        if (unique(row.judgeIds,"panel").length !== 3 || !p.tutors.some(t => t.id === row.tutorId) ||
            row.judgeIds.some(j => ![...p.judges,...p.alternates].some(m => m.id === j))) return false;
      }
    }
    if (jobs.length && !p.student) return false;
    if (counts.jobs > counts.complete && !blocked && !p.callUpperBound.length) return false;
    if (p.callUpperBound.length % 2) return false;
    const charges: Record<Role, (number | null)[]> = { tutor: [], student: [], judge: [] };
    for (let i = 0; i < p.callUpperBound.length; i += 2) {
      const a = p.callUpperBound[i]!, b = p.callUpperBound[i + 1]!;
      const selected = a.role === "student" ? p.student?.id === a.model : a.role === "tutor" ?
        p.tutors.some(t => t.id === a.model) : p.panels.some(row => row.judgeIds.includes(a.model));
      if (!selected || a.unit !== "logical_generation" || b.unit !== "transport_attempt" ||
          a.simulated !== (p.mode !== "hybrid_calibration" || a.role !== "student") ||
          a.model !== b.model || a.role !== b.role || a.simulated !== b.simulated ||
          a.reservationUsdPerAttempt !== b.reservationUsdPerAttempt || a.outputTokens !== b.outputTokens ||
          a.assumedMessages !== b.assumedMessages || (a.calls === null) !== (b.calls === null) ||
          (a.calls !== null && (!a.calls || ![1,2,3,4].includes(b.calls! / a.calls)))) return false;
      // 仅按传输尝试复算，逻辑生成行已包含在其中。
      charges[b.role].push(b.calls === null || b.reservationUsdPerAttempt === null
        ? null : dollars(b.calls * b.reservationUsdPerAttempt));
    }
    // 未能规划或剩余范围未知时保留 null。已全部跳过时，空明细才表示零费用。
    const unknownScope = !jobs.length || counts.unknown > 0 || (counts.complete < jobs.length && !p.callUpperBound.length);
    const subtotals = (["tutor", "student", "judge"] as const).map(role => {
      const subtotal = unknownScope ? null : sumUsd(charges[role]);
      if (cost.byRole[role] !== subtotal) invalid("costEnvelopeUsd.byRole");
      return subtotal;
    });
    if ((ledger.status === "read_only") !== !!ledger.snapshotIdentity ||
        (ledger.status === "unavailable" && (ledger.spentUsd !== null || ledger.sharedSpentUsd !== null || counts.unknown !== jobs.length)) ||
        budget.spentUsd !== ledger.spentUsd || budget.sharedSpentUsd !== ledger.sharedSpentUsd ||
        (cost.status === "unknown") !== (cost.total === null) || cost.total !== sumUsd(subtotals) ||
        (counts.unknown && (cost.total !== null || p.callUpperBound.some(c => c.calls !== null))) ||
        (cost.status === "bounded" && (counts.complete !== jobs.length || cost.total !== 0)) ||
        (budget.withinBudget === true && (blocked || cost.status !== "bounded" || budget.spentUsd === null ||
          budget.budgetUsd === null || (budget.sharedSpentUsd ?? budget.spentUsd) > budget.budgetUsd))) return false;
    return true;
  } catch { return false; }
}
