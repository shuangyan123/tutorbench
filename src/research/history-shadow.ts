import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  parseAndValidateTutorResponseCorpus,
  parseTutorGenerationSpec,
  resolveTutorCaseLocale,
  type TutorEvalDataset,
  type TutorResponseCorpus,
  type TutorEvalTutorDescriptor,
  type TutorGenerationSpec,
} from "../contracts/index.js";
import { deriveTutorResponseId } from "../corpus/identity.js";
import { loadTutorEvalDataset } from "../datasets/index.js";

type Dict = Record<string, unknown>;
type Disposition = "AVAILABLE" | "QUARANTINED" | "MISSING";
const KIND = "D02_HISTORICAL_SOURCE";
const ADMISSION = "INTERNAL_RESEARCH_ONLY";

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error("D02 historical evidence rejected.");
}
/**
 * D02 raw-byte boundary: JSON.parse alone silently keeps the last occurrence
 * of a duplicate name. Keep its ordinary grammar/UTF-8 behavior, then examine
 * the original string tokens before permitting the decoded evidence to escape.
 * One set per object (arrays have no name set); decode escaped names with
 * JSON.parse so equivalent literal/unicode spellings cannot evade detection.
 */
export function parseHistoricalEvidenceJson(bytes: Buffer): unknown {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const decoded: unknown = JSON.parse(text);
  const stack: (Set<string> | null)[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i++]!;
    if (c === "{") stack.push(new Set<string>());
    else if (c === "[") stack.push(null);
    else if (c === "}" || c === "]") stack.pop();
    else if (c === '"') {
      const start = i - 1;
      // Syntax has already been validated. Skip each escaped code unit and
      // consume the whole string, including braces and key-like value text.
      while (i < text.length) {
        const part = text[i++]!;
        if (part === "\\") i++;
        else if (part === '"') break;
      }
      let next = i;
      while (next < text.length && /[ \t\r\n]/u.test(text[next]!)) next++;
      if (text[next] === ":") {
        const names = stack.at(-1);
        check(names !== null && names !== undefined);
        const name = JSON.parse(text.slice(start, i)) as string;
        check(!names.has(name));
        names.add(name);
      }
    }
  }
  return decoded;
}

function record(value: unknown): Dict {
  check(value !== null && typeof value === "object" && !Array.isArray(value));
  return value as Dict;
}
function fields(value: Dict, required: string[], optional: string[] = []): void {
  check(required.every(k => Object.hasOwn(value,k)) &&
    Object.keys(value).every(k => required.includes(k) || optional.includes(k)));
}
function words(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
function id(value: unknown): value is string {
  return words(value) && value.length <= 120 && !/[\s|]/u.test(value);
}
function digest(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}
function hash(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/u.test(value);
}
function nullableId(value: unknown): value is string | null {
  return value === null || id(value);
}
function list(value: unknown): unknown[] {
  check(Array.isArray(value));
  return value;
}
const forbidden = /^(api.?key|auth(orization)?|bearer|base.?url|access.?token|cookie|credentials?|encrypted.?credential|headers|password|private.?key|prompt.?text|raw.?payload|raw.?provider.?payload|request.?payload|secret|system.?prompt|token|hidden.?reasoning|reasoning.?content|chain.?of.?thought)$/iu;
function checkSanitized(value: unknown): void {
  // The independent source extractor is responsible for sanitizing values.
  // Do not echo private content even when the metadata is rejected.
  if (Array.isArray(value)) for (const item of value) checkSanitized(item);
  else if (typeof value === "object" && value !== null) {
    for (const [k,item] of Object.entries(value)) {
      check(!forbidden.test(k) && k !== "__proto__" && k !== "constructor" && k !== "prototype");
      checkSanitized(item);
    }
  }
}

function sourceRef(value: unknown): void {
  const r=record(value);
  fields(r,["artifact","sha256"],["member","memberSha256"]);
  check(words(r.artifact) && hash(r.sha256));
  if (Object.hasOwn(r,"member") || Object.hasOwn(r,"memberSha256")) {
    check(words(r.member) && hash(r.memberSha256));
  }
}
function checkMetadata(r: Dict): void {
  const refs=list(r.source);
  check(refs.length>0);
  refs.forEach(sourceRef);
  if (r.receipt !== null) {
    const receipt=record(r.receipt);
    check(hash(receipt.receiptSha256));
  }
  if (r.cost !== null) {
    check(Object.keys(record(r.cost)).length>0);
  }
  for(const vote of list(r.blindVotes)) check(Object.keys(record(vote)).length>0);
  check(words(r.reason));
}

interface HistoricalRow {
  row: Dict;
  caseId: string;
  caseVersion: string;
  groupId: string;
  disposition: Disposition;
  responseText: string | null;
}
interface HistoricalGroup {
  group: Dict;
  groupId: string;
  tutor: TutorEvalTutorDescriptor;
  generationSpec?: TutorGenerationSpec;
}
export interface HistoricalShadow {
  schemaVersion: 1;
  kind: "D02_RESEARCH_SHADOW";
  admission: "INTERNAL_RESEARCH_ONLY";
  formalEligible: false;
  sourceSha256: string;
  coverage: { planned: number; available: number; quarantined: number; missing: number; visible: number };
  sourceIndex: Dict;
  corpora: { groupId: string; corpus: TutorResponseCorpus }[];
}

function groupOf(value: unknown): HistoricalGroup {
  const group=record(value);
  fields(group,["groupId","tutor","configuration"],["generationSpec"]);
  check(id(group.groupId) && group.groupId.length <= 70);
  const descriptor=record(group.tutor);
  fields(descriptor,["provider","model","promptVersion"],
    ["modelVersion","promptId","reasoningEffort","temperature","seed"]);
  check(id(descriptor.provider) && id(descriptor.model) && id(descriptor.promptVersion));
  for(const key of ["modelVersion","promptId","reasoningEffort"]) {
    check(descriptor[key]===undefined || id(descriptor[key]));
  }
  check(descriptor.temperature===undefined ||
    (typeof descriptor.temperature==="number" && Number.isFinite(descriptor.temperature) && descriptor.temperature>=0));
  check(descriptor.seed===undefined ||
    (typeof descriptor.seed==="number" && Number.isSafeInteger(descriptor.seed) && descriptor.seed>=0));
  check(Object.keys(record(group.configuration)).length>0);
  const generationSpec=group.generationSpec===undefined ? undefined : parseTutorGenerationSpec(group.generationSpec);
  if(generationSpec!==undefined) {
    check(descriptor.promptId===generationSpec.prompt.id && descriptor.promptVersion===generationSpec.prompt.version &&
      (generationSpec.reasoningEffort===undefined || descriptor.reasoningEffort===generationSpec.reasoningEffort) &&
      (generationSpec.temperature===undefined || descriptor.temperature===generationSpec.temperature) &&
      (generationSpec.seed===undefined || descriptor.seed===generationSpec.seed));
  }
  return {
    group, groupId:group.groupId, tutor:descriptor as unknown as TutorEvalTutorDescriptor,
    ...(generationSpec===undefined ? {} : { generationSpec }),
  };
}
function rowOf(value: unknown, dataset: TutorEvalDataset): HistoricalRow {
  const r=record(value);
  fields(r,["caseId","caseVersion","locale","runIndex","groupId","disposition","originalResponseId","originalRequestId",
    "responseText","responseSha256","source","receipt","cost","blindVotes","reason"],
    ["caseHash","messageHash","rubricHash"]);
  for(const key of ["caseHash","messageHash","rubricHash"]) {
    if(Object.hasOwn(r,key)) check(hash(r[key]));
  }
  check(id(r.caseId) && id(r.caseVersion) && id(r.groupId));
  const item=dataset.cases.find(c=>c.id===r.caseId);
  check(item && item.version===r.caseVersion && resolveTutorCaseLocale(item.locale)===r.locale && r.runIndex===1);
  check(r.disposition==="AVAILABLE" || r.disposition==="QUARANTINED" || r.disposition==="MISSING");
  check(nullableId(r.originalResponseId) && nullableId(r.originalRequestId));
  checkMetadata(r);
  check(r.responseText===null || words(r.responseText));
  if (r.responseText===null) check(r.responseSha256===null);
  else check(hash(r.responseSha256) && digest(r.responseText)===r.responseSha256);
  if(r.disposition==="MISSING") check(r.responseText===null && r.originalResponseId===null);
  if(r.disposition==="AVAILABLE") check(words(r.responseText) && id(r.originalResponseId) && r.receipt!==null);
  return {row:r,caseId:r.caseId,caseVersion:r.caseVersion,groupId:r.groupId,
    disposition:r.disposition,responseText:r.responseText};
}

/** Source bytes must be frozen and independently checked against the original
 * archive outside this converter. The caller supplies the externally trusted
 * digest, not a digest found inside the manifest/bundle. The trust boundary is
 * the externally established anchor; neither a self-hash nor a provider label
 * proves the archive is genuine. No network or model execution occurs. */
export async function buildHistoricalShadow(sourceBytes: Buffer, trustedSourceSha256: string): Promise<HistoricalShadow> {
  check(hash(trustedSourceSha256) && digest(sourceBytes)===trustedSourceSha256);
  const source=record(parseHistoricalEvidenceJson(sourceBytes));
  checkSanitized(source);
  fields(source,["schemaVersion","kind","sourceRunId","createdAt","datasetId","datasetVersion","planCaseCount","scope","groups","rows"]);
  check(source.schemaVersion===1 && source.kind===KIND && id(source.sourceRunId) &&
    id(source.datasetId) && id(source.datasetVersion) && words(source.createdAt) &&
    !Number.isNaN(Date.parse(source.createdAt)));
  const dataset=await loadTutorEvalDataset(source.datasetId, source.datasetVersion);
  check(dataset.id===source.datasetId && dataset.version===source.datasetVersion &&
    dataset.cases.length===source.planCaseCount && dataset.cases.length>0);
  const groups=list(source.groups).map(groupOf);
  const byGroup=new Map(groups.map(g=>[g.groupId,g]));
  check(groups.length>0 && groups.length===byGroup.size);
  const rows=list(source.rows).map(v=>rowOf(v,dataset));
  check(rows.length===dataset.cases.length && new Set(rows.map(r=>r.caseId)).size===rows.length &&
    rows.every(r=>byGroup.has(r.groupId)) && groups.every(g=>rows.some(r=>r.groupId===g.groupId)));
  const scope=record(source.scope);
  check(scope.exploratoryOnly===true && scope.formalAdmission===false && words(scope.originalFormalR3));
  sourceRef(scope.sourceDatasetFreeze);
  check(scope.originalVisible===rows.filter(r=>r.responseText!==null).length &&
    scope.originalMissing===rows.filter(r=>r.disposition==="MISSING").length &&
    scope.originalVisibleQuarantined===rows.filter(r=>r.disposition==="QUARANTINED" && r.responseText!==null).length);
  const seenResponse=new Set<string>(),seenRequest=new Set<string>();
  for(const r of rows) {
    const provider=byGroup.get(r.groupId)!.tutor.provider;
    for(const [value,set] of [[r.row.originalResponseId,seenResponse],[r.row.originalRequestId,seenRequest]] as const) {
      if(value!==null){ const key=JSON.stringify([provider,value]);check(!set.has(key));set.add(key); }
    }
  }
  const canonicalIds=new Map<string,string>();
  const corpora: HistoricalShadow["corpora"]=[];
  for(const g of groups) {
    const available=rows.filter(r=>r.groupId===g.groupId && r.disposition==="AVAILABLE");
    const identity={
      corpusId:`d02-research-${trustedSourceSha256.slice(0,24)}-${g.groupId}`,
      corpusVersion:"d02-shadow-v1",
      datasetId:dataset.id,datasetVersion:dataset.version,tutor:g.tutor,
      ...(g.generationSpec===undefined ? {} : { generationSpec:g.generationSpec }),
    };
    if(available.length===0) continue;
    const responses=available.map(r=>{
      const responseId=deriveTutorResponseId({...identity,caseId:r.caseId,caseVersion:r.caseVersion,runIndex:1});
      canonicalIds.set(r.caseId,responseId);
      return {schemaVersion:1,responseId,caseId:r.caseId,caseVersion:r.caseVersion,
        runIndex:1,responseText:r.responseText,
        provenance:"external"};
    });
    const corpus=parseAndValidateTutorResponseCorpus({
      schemaVersion:1,...identity,createdAt:source.createdAt,coverage:"partial",
      runsPerCase:1,provenance:"external",responses,
    },dataset);
    corpora.push({groupId:g.groupId,corpus});
  }
  const sourceIndex: Dict={
    schemaVersion:1,kind:KIND,sourceRunId:source.sourceRunId,createdAt:source.createdAt,
    datasetId:source.datasetId,datasetVersion:source.datasetVersion,planCaseCount:source.planCaseCount,
    scope:source.scope,groups:source.groups,
    rows:rows.map(({row,caseId})=>{
      // Strip only visible text. Keep its exact digest and external identity,
      // all evidence references, dispositions, original fees and frozen votes.
      const {responseText: _text,...metadata}=row;
      return {...metadata,canonicalResponseId:canonicalIds.get(caseId)??null};
    }),
  };
  return {
    schemaVersion:1,kind:"D02_RESEARCH_SHADOW",admission:ADMISSION,formalEligible:false,
    sourceSha256:trustedSourceSha256,sourceIndex,corpora,
    coverage:{planned:rows.length,available:canonicalIds.size,
      quarantined:rows.filter(r=>r.disposition==="QUARANTINED").length,
      missing:rows.filter(r=>r.disposition==="MISSING").length,
      visible:rows.filter(r=>r.responseText!==null).length},
  };
}

export async function verifyHistoricalShadow(sourceBytes: Buffer, trustedSourceSha256: string, candidate: unknown): Promise<void> {
  const expected=await buildHistoricalShadow(sourceBytes,trustedSourceSha256);
  check(isDeepStrictEqual(candidate,expected));
}
