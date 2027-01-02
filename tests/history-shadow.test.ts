import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { loadTutorEvalDataset } from "../src/datasets/index.js";
import { resolveTutorCaseLocale, assertValidTutorResponseCorpus } from "../src/contracts/index.js";
import { runTutorResponseCorpus } from "../src/runner/index.js";
import { buildHistoricalShadow, parseHistoricalEvidenceJson, verifyHistoricalShadow } from "../src/research/history-shadow.js";

const sha=(v: string | Buffer)=>createHash("sha256").update(v).digest("hex");
const bytes=(v: unknown)=>Buffer.from(JSON.stringify(v),"utf8");
async function fixture(){
  const dataset=await loadTutorEvalDataset("tutor-eval-v0.2a");
  const rows=dataset.cases.map((c,i)=>{
    const responseText=i<3?`SYNTHETIC ONLY: ${i} 教学`:null;
    return {caseId:c.id,caseVersion:c.version,locale:resolveTutorCaseLocale(c.locale),runIndex:1,
      groupId:"synthetic-group",disposition:i<2?"AVAILABLE":i===2?"QUARANTINED":"MISSING",
      originalResponseId:responseText===null?null:`synthetic-response-${i}`,originalRequestId:null,
      responseText,responseSha256:responseText===null?null:sha(responseText),
      source:[{artifact:"synthetic archive",sha256:sha("archive"),member:"synthetic receipt",memberSha256:sha("receipt "+i)}],
      receipt:responseText===null?null:{receiptSha256:sha("receipt "+i),returnedModel:"synthetic-alias"},
      cost:responseText===null?null:{currency:"USD",amount:0,scope:"synthetic"},
      blindVotes:responseText===null?[]:[{seatId:"SYNTHETIC_SEAT",sha256:sha("ballot "+i)}],
      reason:"synthetic protocol test"};
  });
  return {dataset,source:{schemaVersion:1,kind:"D02_HISTORICAL_SOURCE",sourceRunId:"synthetic-d02",
    createdAt:"2026-01-01T00:00:00.000Z",datasetId:dataset.id,datasetVersion:dataset.version,
    planCaseCount:dataset.cases.length,
    scope:{exploratoryOnly:true,formalAdmission:false,originalFormalR3:"0/96",originalVisible:3,
      originalMissing:dataset.cases.length-3,originalVisibleQuarantined:1,
      sourceDatasetFreeze:{artifact:"synthetic dataset",sha256:sha("dataset")}},
    groups:[{groupId:"synthetic-group",tutor:{provider:"synthetic-provider",model:"synthetic-model",promptVersion:"0.2"},
      configuration:{requestedEffort:"max",maxOutputTokens:32768,route:"synthetic-only"}}],rows}};
}
type Fixture=Awaited<ReturnType<typeof fixture>>["source"];

test("D02 shadow preserves slots, source metadata and exact text; only available rows replay",async()=>{
  const {dataset,source}=await fixture();
  const b=bytes(source), trusted=sha(b), original=bytes(source);
  const shadow=await buildHistoricalShadow(b,trusted);
  assert.deepEqual(shadow.coverage,{planned:source.planCaseCount,available:2,quarantined:1,missing:source.planCaseCount-3,visible:3});
  assert.equal(shadow.formalEligible,false);
  assert.equal(shadow.admission,"INTERNAL_RESEARCH_ONLY");
  const corpus=shadow.corpora[0]!.corpus;
  assert.equal(corpus.provenance,"external");
  assert.equal(corpus.coverage,"partial");
  assertValidTutorResponseCorpus({corpus,dataset});
  const result=await runTutorResponseCorpus({corpus,dataset});
  assert.equal(result.availableResponseCount,2);
  assert.equal(result.missingCaseCount,dataset.cases.length-2);
  assert.equal(result.evaluation.judge,null);
  assert.equal(result.evaluation.caseResults.find(r=>r.caseId===source.rows[0]!.caseId)?.rawTutorResponse,source.rows[0]!.responseText);
  await verifyHistoricalShadow(b,trusted,shadow);
  assert.deepEqual(b,original);
  assert.equal(JSON.stringify(shadow).includes(source.rows[2]!.responseText!),false);
});

test("D02 prevents source/index/text/identity/eligibility substitution against an external anchor",async()=>{
  const {source}=await fixture();
  const b=bytes(source), trusted=sha(b), shadow=await buildHistoricalShadow(b,trusted);
  const edits:((v: Record<string,unknown>)=>void)[]=[
    v=>{delete v.sourceIndex;},v=>{v.formalEligible=true;},v=>{v.admission="FORMAL";},v=>{v.sourceSha256=sha("new");},
  ];
  for(const edit of edits){
    const x=structuredClone(shadow) as unknown as Record<string,unknown>;
    edit(x);await assert.rejects(verifyHistoricalShadow(b,trusted,x));
  }
  // JSON roundtrip models arbitrary untrusted file edits, including coherent
  // changes to more than one field and a forged local checksum.
  const mutants: ((x: typeof shadow)=>void)[]=[
    x=>{x.corpora[0]!.corpus={...x.corpora[0]!.corpus,tutor:{...x.corpora[0]!.corpus.tutor,model:"renamed"}};},
    x=>{const c=x.corpora[0]!.corpus;x.corpora[0]!.corpus={...c,responses:c.responses.map((r,i)=>({...r,responseText:c.responses[1-i]!.responseText}))};},
    x=>{const c=x.corpora[0]!.corpus;x.corpora[0]!.corpus={...c,responses:c.responses.map(r=>({...r,responseId:"forged-id"}))};},
    x=>{x.sourceIndex.groups=[{groupId:"synthetic-group",tutor:{model:"renamed"}}];},
    x=>{x.coverage.available=3;x.coverage.quarantined=0;},
  ];
  for(const edit of mutants){const x=structuredClone(shadow);edit(x);await assert.rejects(verifyHistoricalShadow(b,trusted,x));}
  const changed=structuredClone(source);changed.groups[0]!.tutor.model="renamed";
  const altered=bytes(changed);
  await assert.rejects(buildHistoricalShadow(altered,trusted));
  const rebuilt=await buildHistoricalShadow(altered,sha(altered)); // independent synthetic anchor in this test only
  await assert.rejects(verifyHistoricalShadow(altered,trusted,rebuilt));
});

test("D02 schema rejects internally inconsistent evidence even with a fresh synthetic anchor",async()=>{
  const {source}=await fixture();
  const bad:((s: Fixture)=>void)[]=[
    s=>{s.rows.pop();},s=>{s.rows[1]=structuredClone(s.rows[0]!);},
    s=>{s.rows[0]!.caseVersion="wrong-version";},s=>{s.rows[0]!.runIndex=2;},
    s=>{s.rows[0]!.responseText=" ";s.rows[0]!.responseSha256=sha(" ");},
    s=>{s.rows[0]!.responseText=null;s.rows[0]!.responseSha256=null;},
    s=>{s.rows[0]!.responseSha256=sha("wrong");},
    s=>{s.rows[0]!.originalResponseId=null;},
    s=>{s.rows[1]!.originalResponseId=s.rows[0]!.originalResponseId;},
    s=>{s.rows[0]!.receipt=null;},
    s=>{s.rows[3]!.responseText="fabricated";s.rows[3]!.responseSha256=sha("fabricated");},
    s=>{s.rows[0]!.source=[];},
    s=>{s.rows[0]!.source[0]!.memberSha256="invalid";},
    s=>{s.planCaseCount-=1;},
    s=>{s.scope.originalVisible=2;},
    s=>{s.scope.formalAdmission=true;},
  ];
  for(const edit of bad){const x=structuredClone(source);edit(x);const b=bytes(x);await assert.rejects(buildHistoricalShadow(b,sha(b)));}
});

test("D02 all-isolated group projects no corpus and preserves all slots",async()=>{
  const {source}=await fixture();
  source.rows.forEach(r=>{if(r.disposition==="AVAILABLE") r.disposition="QUARANTINED";});
  source.scope.originalVisibleQuarantined=3;
  const b=bytes(source), result=await buildHistoricalShadow(b,sha(b));
  assert.equal(result.corpora.length,0);
  assert.equal(result.coverage.quarantined,3);
  assert.equal(result.coverage.planned,source.planCaseCount);
});

test("D02 real CLI requires both independently pinned source and bound bundle",async()=>{
  const {source}=await fixture();
  const dir=await mkdtemp(join(tmpdir(),"d02-history-test-"));
  try{
    const b=bytes(source),trust=sha(b),manifest=join(dir,"source.json"),bundle=join(dir,"bundle.json");
    await writeFile(manifest,b);
    const cli=resolve("dist/src/cli/tutorbench.js");
    const run=(...args:string[])=>spawnSync(process.execPath,
      ["--permission","--allow-fs-read=*","--allow-fs-write="+dir,cli,"history-import",...args],{encoding:"utf8"});
    const common=["--source",manifest,"--source-sha256",trust];
    const build=run("build",...common,"--output",bundle);
    assert.equal(build.status,0,build.stderr);
    assert.equal(run("verify",...common,"--bundle",bundle).status,0);
    assert.equal(run("build",...common,"--output",bundle).status,1);
    assert.equal(run("verify","--bundle",bundle).status,1);
    assert.equal(run("verify","--source",manifest,"--source-sha256",sha("not the trusted source"),"--bundle",bundle).status,1);
    const x=JSON.parse(await readFile(bundle,"utf8")) as Record<string,unknown>;
    delete x.sourceIndex;await writeFile(bundle,bytes(x));
    assert.equal(run("verify",...common,"--bundle",bundle).status,1);
  }finally{await rm(dir,{recursive:true,force:true});}
});


test("D02 raw JSON rejects every duplicate object member, including decoded aliases",()=>{
  const invalid=[
    '{"a":1,"a":1}',
    '{"a":1,"a":2}',
    '{"scope":{"a":1,"a":2}}',
    '{"rows":[{"x":0},{"x":1,"x":2}]}',
    '{"nested":[[{"receipt":{"id":1,"id":2}}]]}',
    '{"x":1,"\\u0078":2}',
    '{"\\u0078":2,"x":1}',
    '{"\\uD83D\\uDE00":1,"😀":2}',
    '{"\\"":1,"\\u0022":2}',
    '{"\\\\":1,"\\u005c":2}',
    '{"":0,"":1}',
    '{"__proto__":1,"__proto__":2}',
    '{"candidate":{"formalEligible":true, "formalEligible" :false}}',
  ];
  for(const raw of invalid){
    // The native parser accepts every negative (including last-value-wins).
    assert.doesNotThrow(()=>JSON.parse(raw));
    assert.throws(()=>parseHistoricalEvidenceJson(Buffer.from(raw,"utf8")),/D02 historical evidence rejected/);
  }
  const valid=[
    '{"scope":{"x":1},"rows":[{"x":2},{"x":3}],"x":4}',
    ' [ { "x" : 1 } , { "\\u0078" : 2 } ] ',
    '{"a":"escaped \\"a\\":123 { [ ] }","b":"\\\\","ç":0,"ç":1}',
    '{"a":"\\\\u0061","\\u0061not":1,"A":2}',
    '{"nested":[{"name":{"key":"value"}},{"name":{"key":"other"}}]}',
  ];
  for(const raw of valid)
    assert.deepEqual(parseHistoricalEvidenceJson(Buffer.from(raw,"utf8")),JSON.parse(raw));
  assert.throws(()=>parseHistoricalEvidenceJson(Buffer.from('{"a":1,}',"utf8")));
  assert.throws(()=>parseHistoricalEvidenceJson(Buffer.from([0xff])));
});

test("D02 CLI rejects duplicate root/isolated-row candidate and newly anchored source bytes",async()=>{
  const {source}=await fixture();
  const dir=await mkdtemp(join(tmpdir(),"d02-history-duplicates-"));
  try{
    const b=bytes(source),trust=sha(b),manifest=join(dir,"source.json"),bundle=join(dir,"bundle.json");
    await writeFile(manifest,b);
    const cli=resolve("dist/src/cli/tutorbench.js");
    const run=(...args:string[])=>spawnSync(process.execPath,
      ["--permission","--allow-fs-read=*","--allow-fs-write="+dir,cli,"history-import",...args],{encoding:"utf8"});
    const common=["--source",manifest,"--source-sha256",trust];
    assert.equal(run("build",...common,"--output",bundle).status,0);
    const original=await readFile(bundle,"utf8");
    const raw=JSON.stringify(JSON.parse(original));
    const originalObject: unknown=JSON.parse(original);
    const negative=[
      raw.replace('"formalEligible":false','"formalEligible":true,"formalEligible":false'),
      raw.replace('"disposition":"QUARANTINED"','"disposition":"AVAILABLE","disposition":"QUARANTINED"'),
      raw.replace('"formalEligible":false','"\\u0066ormalEligible":true,"formalEligible":false'),
      raw.replace('"disposition":"QUARANTINED"','"disposition":"AVAILABLE","dispositio\\u006e":"QUARANTINED"'),
      raw.replace('"originalVisible":3','"originalVisible":3,"originalVisible":3'),
      raw.replace('"seatId":"SYNTHETIC_SEAT"','"seatId":"duplicate","seatId":"SYNTHETIC_SEAT"'),
    ];
    for(const mutated of negative){
      assert.notEqual(mutated,raw);
      assert.deepEqual(JSON.parse(mutated),originalObject);
      await writeFile(bundle,mutated);
      const result=run("verify",...common,"--bundle",bundle);
      assert.equal(result.status,1);
      assert.match(result.stderr,/D02 historical evidence rejected/);
    }
    // A normal formatting change and repeated names in different objects are
    // legal, even when the source's independent anchor remains fixed.
    await writeFile(bundle," \n"+raw+"\n");
    assert.equal(run("verify",...common,"--bundle",bundle).status,0);
    const sourceRaw=b.toString("utf8");
    const invalidSource=[
      sourceRaw.replace('"exploratoryOnly":true','"exploratoryOnly":false,"exploratoryOnly":true'),
      sourceRaw.replace('"disposition":"QUARANTINED"','"disposition":"AVAILABLE","dispositio\\u006e":"QUARANTINED"'),
      sourceRaw.replace('"seatId":"SYNTHETIC_SEAT"','"seatId":"SYNTHETIC_SEAT","seatId":"SYNTHETIC_SEAT"'),
    ];
    for(const [index,mutated] of invalidSource.entries()){
      assert.notEqual(mutated,sourceRaw);
      assert.deepEqual(JSON.parse(mutated),JSON.parse(sourceRaw));
      const sourceBytes=Buffer.from(mutated,"utf8");
      const fresh=sha(sourceBytes); // synthetic newly pinned raw-byte anchor
      await assert.rejects(buildHistoricalShadow(sourceBytes,fresh));
      await writeFile(manifest,sourceBytes);
      const output=join(dir,"not-produced-"+index+".json");
      const args=["--source",manifest,"--source-sha256",fresh];
      assert.equal(run("build",...args,"--output",output).status,1);
      await assert.rejects(readFile(output));
      assert.equal(run("verify",...args,"--bundle",bundle).status,1);
    }
  }finally{await rm(dir,{recursive:true,force:true});}
});
