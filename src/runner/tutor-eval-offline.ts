import { createHash } from "node:crypto";
import {
  assertValidTutorResponseCorpus, parseTutorResponseCorpus, partitionTutorEvalRubrics,
  TUTOR_EVAL_EVALUATOR_VERSION,
} from "../contracts/index.js";
import { deriveTutorResponseId } from "../corpus/identity.js";
import { resolveTutorResponseCorpusDatasetVersion } from "../datasets/corpus-version-resolution.js";
import { loadTutorEvalDataset } from "../datasets/index.js";
import {
  DEFAULT_TUTOR_EVAL_SCORING_CONFIG, normalizeTutorEvalScoringConfig, tutorEvalScoringIdentity,
} from "../scoring/index.js";
import { prepareTutorResponseCorpusResume, tutorResponseCorpusCaseRunKey } from "./tutor-response-corpus-resume.js";
import {
  resolveTutorResponseCorpusSelection, runTutorResponseCorpus, type TutorResponseCorpusSelectionOptions,
} from "./tutor-response-corpus-runner.js";

interface Request extends TutorResponseCorpusSelectionOptions {
  file: string;
  attempt: number;
}

function digest(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

function check(valid: boolean): asserts valid {
  if (!valid) throw new Error("offline_evaluation_invalid");
}

/** 只捕获解析后的快照，执行阶段不重新打开路径，也不接受外部 Runner 选项。 */
export async function prepareOfflineEvaluation(bytes: Buffer, request: Request) {
  const corpus = parseTutorResponseCorpus(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
  const { corpusId, corpusVersion, datasetId, datasetVersion, runsPerCase } = corpus;
  check(runsPerCase <= corpus.responses.length);
  const dataset = await loadTutorEvalDataset(datasetId,
    resolveTutorResponseCorpusDatasetVersion(datasetId, datasetVersion));
  // 在完整性验证逐项枚举缺失记录前，先排除不可能完整的矩阵。
  if (corpus.coverage === "full") check(dataset.cases.length * runsPerCase === corpus.responses.length);
  assertValidTutorResponseCorpus({ corpus, dataset });
  const responses = new Map(corpus.responses.map(response => {
    const { caseId, caseVersion, runIndex } = response;
    check(response.responseId === deriveTutorResponseId({ ...corpus, caseId, caseVersion, runIndex }));
    return [tutorResponseCorpusCaseRunKey(caseId, runIndex), response] as const;
  }));
  const { caseIds = [], limit } = request;
  const selectionOptions = { caseIds, ...(limit === undefined ? {} : { limit }) };
  const { dataset: selected, selection } = resolveTutorResponseCorpusSelection(corpus, dataset, selectionOptions);
  const scoring = normalizeTutorEvalScoringConfig(DEFAULT_TUTOR_EVAL_SCORING_CONFIG);
  const tasks = selected.cases.flatMap(item => {
    const requiresJudge = partitionTutorEvalRubrics(item).judgeRubrics.length > 0;
    return Array.from({ length: runsPerCase }, (_, index) => {
      const runIndex = index + 1;
      const response = responses.get(tutorResponseCorpusCaseRunKey(item.id, runIndex));
      check(response !== undefined && response.caseVersion === item.version);
      return { caseId: item.id, caseVersion: item.version, runIndex, responseId: response.responseId, requiresJudge };
    });
  });
  check(tasks.length > 0 && tasks.length === selection.selectedResponseCount);
  const identity = {
    schemaVersion: 1, protocol: "tutor-eval.offline", attempt: request.attempt, file: request.file,
    corpusId, corpusVersion, corpusSha256: digest(bytes),
    datasetId: dataset.id, datasetVersion: dataset.version, datasetSha256: digest(JSON.stringify(dataset)),
    evaluatorVersion: TUTOR_EVAL_EVALUATOR_VERSION, scoring, scoringIdentity: tutorEvalScoringIdentity(scoring),
    judge: null, selection, runsPerCase, tasks,
  };
  const planHash = digest(JSON.stringify(identity));
  const plan = { ...identity, planHash, output: `runs/tutor-eval/${planHash}/result.json` };

  async function execute(runId: string, advance: () => Promise<void>) {
    let completed = 0;
    const result = await runTutorResponseCorpus({
      corpus, dataset, scoring, runId, ...selectionOptions,
      async onCaseRun(caseId, runIndex) {
        const task = tasks[completed++];
        check(task?.caseId === caseId && task.runIndex === runIndex);
        await advance();
      },
    });
    const evaluation = result.evaluation;
    check(completed === tasks.length && evaluation.caseResults.length === tasks.length &&
      evaluation.runId === runId && evaluation.judge === null);
    evaluation.caseResults.forEach((item, index) => {
      const task = tasks[index]!;
      const response = responses.get(tutorResponseCorpusCaseRunKey(item.caseId, item.runIndex));
      check(item.caseId === task.caseId && item.runIndex === task.runIndex &&
        response?.responseText === item.rawTutorResponse &&
        (!task.requiresJudge || (item.status === "error" && item.overallScore === null &&
          item.diagnostics?.[0]?.code === "judge_unavailable")));
    });
    // 复用完整结果与评分来源校验，绝不从进度计数构造旧结果。
    prepareTutorResponseCorpusResume({
      previousEvaluation: result, corpus, dataset, selectedCases: selected.cases, selection, scoring,
    });
    return result;
  }
  return { plan, execute };
}
