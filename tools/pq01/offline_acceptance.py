"""Run the private Draft 2 fixtures through the compiled pilot CLI. No live provider transport."""
import argparse
import copy
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys


def read(path):
    return json.loads(path.read_bytes())


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=True, indent=2), encoding="utf8")


def main():
    parser = argparse.ArgumentParser()
    for name in ("packet", "cards", "config", "work"):
        parser.add_argument("--" + name, type=Path, required=True)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    cli = ["node", str(root / "dist/src/cli/premium.js")]
    scorer = [sys.executable, "-X", "utf8", "-I", str(root / "tools/pq01/score_judges.py")]
    # 只传递操作系统路径；所有选票来自本地 fixtures。
    env = {k: os.environ[k] for k in ("PATH","SystemRoot","WINDIR","HOME","USERPROFILE","TEMP","TMP") if k in os.environ}

    def run(argv, expected=0):
        res = subprocess.run(argv, env=env, capture_output=True, encoding="utf8", timeout=120, check=False)
        if res.returncode != expected:
            raise RuntimeError(f"expected {expected}, got {res.returncode}: {res.stderr[-400:]} {res.stdout[:200]}")
        return res

    packet, work = args.packet, args.work
    work.mkdir(mode=0o700)
    gold = packet / "gold"
    base = ["--card-id","pq-01-quadratic-roots","--cards",args.cards,"--gold",gold,"--judge-prompts",
            packet/"judge-prompts/premium-judge-rubric.v1.draft.md","--freeze",packet/"preregistration/pq01-v1.2.2-pro-high-freeze.json",
            "--preregistration",packet/"preregistration/pq01-pilot-preregistration.draft.json"]
    suites = json.loads(run(scorer+["selftest",gold,work/"selftest"]).stdout)
    write(work/"selftest.json",suites)
    reports = {}
    model_ids = dict(zip(("judge-a","judge-b","judge-c"),("alibaba","mistral","minimax")))
    for name in ["perfect","masked-soft-targets"] + [k for k,v in suites.items() if v["verdict"] != "CANNOT_CHECK" and k not in ("perfect","runner-mode-perfect")]:
        source = "perfect" if name == "masked-soft-targets" else name
        ballots = work/("ballots-"+name)
        ballots.mkdir()
        for path in (work/"selftest"/source).glob("*.json"):
            if path.name == "batch.json": continue
            doc = read(path)
            for vote in doc["perJudge"]:
                vote["judgeId"] = model_ids[vote["judgeId"]]
                if name == "masked-soft-targets" and path.name.startswith(("hard-H4-","hard-H5-")):
                    ballot = vote["output"]
                    for t in ballot["turns"]: t.update(correct=True,readsState=True,helpFit=True)
                    ballot["turns"][0]["helpFit"] = False
                    ballot["overall"].update(verdict="flawed",reasons=["help_level"])
            write(ballots/path.name, doc)
        out = work/name
        run(cli+["judge-calibrate",*base,"--config",args.config,"--mock-ballots",ballots,"--out",out])
        expected = suites[source]["expected"]
        result = json.loads(run(scorer+["score",gold,out/"raw","--plan",out/"plan.json"],int(expected[0]=="FAIL")).stdout)
        failed = sorted(k for k,v in result["gates"].items() if not v["pass"])
        assert result["verdict"] == expected[0] and failed == sorted(expected[1]) and result["provenance"] == "synthetic"
        write(out/"score.json",result)
        if name=="masked-soft-targets":
            targets = result["softItems"]["hardCaseTargets"]
            assert len(targets)==4 and all(f["panel"] and not f["expected"] for row in targets.values() for f in row["fields"].values())
        reports[name] = dict(verdict=result["verdict"],failedGates=failed)
    perfect = work/"perfect"
    scratch = work/"malformed"
    shutil.copytree(perfect,scratch)
    raw = scratch/"raw"
    example = next(raw.glob("g4*.json"))
    plan = scratch/"plan.json"
    def reject(name, path, change):
        original = path.read_bytes()
        doc = read(path)
        change(doc)
        write(path,doc)
        try:
            run(scorer+["score",gold,raw,"--plan",plan,"--out",scratch/"score.json"],2)
            result = read(scratch/"score.json")
            assert result["verdict"]=="CANNOT_CHECK" and "gates" not in result
            reports[name] = {"verdict":"CANNOT_CHECK"}
        finally: path.write_bytes(original)
    reject("missing-judge",example,lambda d:d["perJudge"].pop())
    reject("duplicate-judge",example,lambda d:d["perJudge"].append(d["perJudge"][0]))
    reject("foreign-judge",example,lambda d:d["perJudge"][0].update(judgeId="other"))
    reject("null-identity",example,lambda d:d["judgeConfig"]["judges"][0].update(resolvedModel=None))
    reject("duplicate-config",example,lambda d:d["judgeConfig"]["judges"].append(d["judgeConfig"]["judges"][0]))
    reject("bad-config-shape",example,lambda d:d.update(judgeConfig=[]))
    reject("wrong-provider",example,lambda d:d["judgeConfig"]["judges"][0].update(provider="other"))
    reject("missing-pins",plan,lambda d:d.update(pinnedVersions={}))
    reject("plan-manifest-mismatch",plan,lambda d:d.update(goldManifestSha256="sha256:"+"0"*64))
    reject("batch-prompt-mismatch",raw/"batch.json",lambda d:d.update(promptHashes={}))
    reject("receipt-substitution",example,lambda d:d["calls"][0].update(responseTextSha256="sha256:"+"0"*64))
    def repair_drift(d):
        for c in d["calls"]: c["n"] += 1
        first = d["calls"][0]
        d["calls"].insert(0,dict(first,n=first["n"]-1,returnedModel="other"))
        d["perJudge"][0]["rejected"].append({"raw":d["perJudge"][0]["raw"],"reason":"invalid_json","unwrapped":False})
    reject("repair-drift",example,repair_drift)
    reject("judge-profile-version",example,lambda d:d["judgeConfig"].update(version="pq01-draft2"))
    reject("qwen-temperature-drift",example,lambda d:d["calls"][0]["pilotParameters"]["request"].update(temperature=0.1))
    reject("mistral-effort-drift",example,lambda d:d["calls"][1]["pilotParameters"]["request"].update(reasoningSetting="low"))
    reject("minimax-temperature-on-wire",example,lambda d:d["calls"][2]["pilotParameters"]["request"].update(temperature=1))
    reject("minimax-effective-drift",example,lambda d:d["calls"][2]["pilotParameters"]["providerDeclaredEffective"].update(temperature=0))
    reject("judge-route-drift",example,lambda d:d["calls"][0]["pilotRoute"].update(endpoint="https://example.org"))
    reject("plan-execution-version-drift",plan,lambda d:d.update(executionConfigVersion="legacy"))
    reject("model-lock-mismatch",raw/"batch.json",lambda d:d.update(modelLockSha256="sha256:"+"0"*64))
    reject("plan-parameter-fingerprint",plan,lambda d:d.update(judgeContractSha256="sha256:"+"0"*64))
    original = plan.read_bytes()
    plan.write_bytes(b"[]")
    run(scorer+["score",gold,raw,"--plan",plan,"--out",scratch/"score.json"],2)
    assert read(scratch/"score.json")["verdict"]=="CANNOT_CHECK"
    plan.write_bytes(original)
    # 验收只走开跑前检查，使用脱离凭据的环境。输出目录应始终不存在。
    cfg = read(args.config)
    cfg.update(budgetUsd=25,hardCapUsd=25)
    candidate = work/"candidate.json"
    launch = cli+["run","--live",*base,"--config",candidate,"--out",work/"unused"]
    def denied(name, conf, evidence, error):
        write(candidate,conf)
        result = run(launch+([] if evidence is None else ["--p1-evidence",evidence]),1)
        assert error in result.stderr and not (work/"unused").exists(), (name,result.stderr)
        reports[name] = {"rejectedBeforeDispatch":True}
    formal = cli+["judge-calibrate","--live",*base,"--config",args.config,"--out",work/"formal-unused"]
    result = run(formal,1)
    assert "p1_authorization_required" in result.stderr and not (work/"formal-unused").exists()
    reports["formal-no-grant"] = {"rejectedBeforeDispatch":True}
    denied("missing-P1",cfg,None,"p1_required")
    denied("synthetic-PASS",cfg,perfect,"p1_provenance")
    forged = read(raw/"batch.json")
    forged.update(provenance="live",verdict="PASS")
    write(raw/"batch.json",forged)
    denied("forged-live-PASS",cfg,scratch,"p1_custody")
    legacy = copy.deepcopy(forged)
    legacy["judgeContractVersion"] = "pq01-draft2-provider-params-v2"
    write(raw/"batch.json", legacy)
    denied("v2-live-PASS",cfg,scratch,"p1_contract")
    old_plan = read(plan)
    for key in ("judgeContractVersion","judgeContractSha256","judgeParameters"):
        old_plan.pop(key)
        forged.pop(key)
    write(plan,old_plan)
    forged["planSha256"] = "sha256:" + hashlib.sha256(plan.read_bytes()).hexdigest()
    write(raw/"batch.json",forged)
    denied("old-contract-PASS",cfg,scratch,"p1_contract")
    for name,change,error in [
        ("drifted-student",lambda c:c["studentInference"].update(maxOutputTokens=8191),"student_freeze"),
        ("conflicting-developers",lambda c:c["tutors"][1].update(developer=c["student"]["developer"]),"panel_or_design"),
        ("missing-price",lambda c:c["prices"]["models"].pop(),"pilot.prices"),
        ("higher-price-drift",lambda c:c["prices"]["models"][5].update(outputUsdPerMillion=5),"pilot.prices"),
        ("native-price-drift",lambda c:c["prices"]["models"][5]["native"].update(input=1),"pilot.prices"),
        ("currency-drift",lambda c:c["prices"]["models"][5]["native"].update(currency="USD"),"native.currency"),
        ("endpoint-override",lambda c:c["judges"][0].update(endpoint="https://example.org"),"unexpected_field"),
        ("changed-judge-pin",lambda c:c["judges"][0].update(pinnedVersion="other"),"model_identity"),
        ("changed-judge-contract",lambda c:c.update(judgeConfigVersion="pq01-draft2"),"judge_contract_version")]:
        changed=copy.deepcopy(cfg)
        change(changed)
        denied(name,changed,perfect,error)
    summary={"selftests":len(suites),"mockOnly":True,"results":reports,
             "scorerSha256":hashlib.sha256(Path(scorer[-1]).read_bytes()).hexdigest()}
    write(work/"acceptance.json",summary)
    print(json.dumps(summary))


if __name__=="__main__":
    main()
