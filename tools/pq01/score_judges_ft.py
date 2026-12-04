"""Versioned transport evidence verification and read-only partial P1 audit."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
from decimal import Decimal
import itertools
import json
from pathlib import Path
import re
import runpy
import sqlite3
import sys

R1 = runpy.run_path(str(Path(__file__).with_name("score_judges_r1.py")))
V5 = R1["V5"]
sha = V5["sha_file"]
load = V5["json_file"]
VERSION = "pq01-p1-v5-ft1"
POLICY = {"version": "evaluation-transport-v1", "maxAttemptsPerWire": 2,
          "backoffMs": 2000, "maxRetryAfterMs": 60000, "consecutiveExhaustedPerProvider": 2}
SUFFIX = 34
TRANSIENT = {"http_408", "http_429", "http_502", "http_503", "http_504", "http_520"}
NETWORK = {"connect_failure", "connect_timeout", "tls_handshake", "headers_wait", "body_read", "pre_response"}
CAUSES = {"EAI_AGAIN", "ENOTFOUND", "ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH", "ECONNRESET", "ETIMEDOUT",
          "EPIPE", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT", "UND_ERR_SOCKET"}
HISTORY = {"stop.json", "partial-1.json", "partial-2.json", "r1/contract.json", "r1/stop.json",
           "r1/original-status.json", "r1/config.json", "r1/original.sqlite", "ft/original-r1-status.json"}


class AuditError(ValueError):
    def __init__(self, status, reason):
        super().__init__(reason)
        self.status = status


def require(condition, reason, status="EVIDENCE_INTEGRITY_FAILED"):
    if not condition:
        raise AuditError(status, reason)


def retry_delay(entry):
    call = entry["call"]
    code = call["error"]
    cause = call.get("transportCause")
    network = code in {"provider_error", "not_dispatched", "timeout", "invalid_response"} and (
        call.get("transportDiagnostic") in NETWORK and
        (cause in CAUSES or code == "timeout" and cause in (None, "ABORT_ERR")))
    if code not in TRANSIENT and not network:
        return None
    delay = entry.get("transport", {}).get("retryAfterMs", 0)
    return max(delay, 2000) if type(delay) is int and 0 <= delay <= 60000 else None


def old_prefix(root, path, tables, length):
    history = R1["ledger"](root / path)
    require(len(history["calls"]) == length and history["calls"] == tables["calls"][:length] and
            history["metadata"] == tables["metadata"] and history["stops"] == tables["stops"][:len(history["stops"])] and
            history["authorizations"] == tables["authorizations"][:len(history["authorizations"])], "ledger prefix changed")
    return history


def check_history(root, files, required, directories):
    require(required <= files.keys(), "historical evidence is incomplete")
    for name, expected in files.items():
        allowed = re.fullmatch(directories + r"/[A-Za-z0-9-]+\.json", name)
        require(name in required or allowed, "invalid historical path")
        require(sha(root / name) == expected, "historical evidence digest changed")


def contract_audit(root, plan, plan_file, tables, batch):
    auth_error = "AUTHORIZATION_OR_CONTRACT_FAILED"
    marker = batch.get("ft") if batch else None
    if (root / "ft/contract.json").is_file():
        file = root / "ft/contract.json"
        contract = load(file)
        wanted = {"version": VERSION, "policy": POLICY, "planSha256": sha(plan_file),
                  "matrixSha256": plan["requestMatrixSha256"], "modelLockSha256": plan["modelLockSha256"],
                  "judgeContractSha256": plan["judgeContractSha256"], "baseScorerSha256": plan["scorerSha256"],
                  "configSha256": sha(root / "r1/config.json"), "scorerSha256": sha(__file__),
                  "inheritedR1Sha256": sha(root / "r1/contract.json"), "ledgerSha256": sha(root / "ft/original.sqlite")}
        require(all(contract.get(k) == v for k, v in wanted.items()) and V5["digest"](contract["runnerSha256"]),
                "FT contract binding", auth_error)
        check_history(root, contract["history"], HISTORY, "(?:raw|ballot-originals|rejected-ballots|syntax-recovery)")
        prior = load(root / "ft/original-r1-status.json")
        require(prior["verdict"] == prior["originalVerdict"] == "CANNOT_CHECK" and
                prior["stop"] == load(root / "r1/stop.json") and prior["stop"]["reason"] == "provider_error",
                "R1 stop binding")
        old = old_prefix(root, "ft/original.sqlite", tables, SUFFIX)
        auths = tables["authorizations"]
        extra = auths[len(old["authorizations"]):]
        receipt = json.loads(extra[0][1]) if extra else None
        require(len(extra) <= 1, "duplicate FT grant", auth_error)
        if receipt:
            require(set(receipt) == {"taskId", "grantSha256", "claimSha256", "ftSha256", "effectiveAt"} and
                    extra[0][0] == receipt["taskId"] and re.fullmatch(r"pq01-p1-v5-ft1-[a-f0-9]{32}", receipt["taskId"]) and
                    receipt["ftSha256"] == sha(file) and
                    all(V5["digest"](receipt[key]) for key in ("grantSha256", "claimSha256")) and
                    datetime.fromisoformat(receipt["effectiveAt"]).tzinfo is not None, "FT grant binding", auth_error)
        if batch:
            require(marker == {"version": VERSION, "policy": POLICY["version"], "contractSha256": sha(file),
                               "ledgerSha256": sha(root / ".p1.sqlite"), "grantReceipt": receipt},
                    "FT completion envelope", auth_error)
            require((batch["provenance"] == "live" and receipt is not None) or
                    (batch["provenance"] == "synthetic" and receipt is None), "FT completion provenance", auth_error)
            if receipt is not None:
                first_dispatch = json.loads(tables["calls"][SUFFIX][2])["calledAt"]
                require(datetime.fromisoformat(receipt["effectiveAt"]) <= datetime.fromisoformat(first_dispatch),
                        "FT grant was not effective at dispatch", auth_error)
        terminal = json.loads(old["calls"][33][3])["call"]
        recovery = json.loads(old["calls"][32][3])["call"]
        replaced = json.loads(old["calls"][31][3])["call"]
        require(terminal["model"] == "minimax" and terminal["error"] == "provider_error" and
                terminal.get("transportDiagnostic") == "tls_handshake" and terminal.get("transportCause") == "ECONNRESET" and
                terminal["usage"] is None and terminal["costEstimated"] and terminal["usd"] == terminal["reservedUsd"] and
                replaced["error"] == "http_520" and recovery["error"] is None and recovery["model"] == "mistral" and
                replaced["model"] == "mistral" and recovery["requestHash"] == replaced["requestHash"] and
                recovery["wireSha256"] == replaced["wireSha256"] and old["calls"][32][4] == 32 and
                recovery["transportRecovery"] == {"originalCall": 32, "contractSha256": contract["inheritedR1Sha256"]},
                "FT source transport lineage")
        return VERSION, marker

    require(marker is None, "FT contract missing", auth_error)
    if (root / "r1/contract.json").is_file():
        contract = load(root / "r1/contract.json")
        require(contract["version"] == "pq01-p1-v5-r1" and contract["planSha256"] == sha(plan_file) and
                contract["matrixSha256"] == plan["requestMatrixSha256"] and
                contract["configSha256"] == sha(root / "r1/config.json") and
                contract["baseScorerSha256"] == sha(Path(__file__).with_name("score_judges.py")) and
                contract["scorerSha256"] == sha(Path(__file__).with_name("score_judges_r1.py")) and
                contract["ledgerSha256"] == sha(root / "r1/original.sqlite"), "R1 contract binding", auth_error)
        R1["check_history"](root, contract)
        old = old_prefix(root, "r1/original.sqlite", tables, 32)
        extra = tables["authorizations"][len(old["authorizations"]):]
        require(len(extra) == 1, "R1 grant missing or duplicated", auth_error)
        receipt = json.loads(extra[0][1])
        require(extra[0][0] == receipt["taskId"] and receipt["r1Sha256"] == sha(root / "r1/contract.json") and
                all(V5["digest"](receipt[key]) for key in ("grantSha256", "claimSha256")), "R1 grant binding", auth_error)
        if batch:
            R1["verify_extension"](root, root / "raw", plan, plan_file, batch)
        return "pq01-p1-v5-r1", None
    return "pq01-p1-v5", None


def evidence_ledger(root, matrices, tables, ft):
    result, occupied, unavailable = {}, Decimal(0), 0
    linked = set()
    for expected, (n, sample, reservation, settled, parent) in enumerate(tables["calls"], 1):
        held = json.loads(reservation)
        row = matrices.get((sample, held["model"]))
        require(n == expected and held["n"] == n and row is not None, "ledger ordinal or matrix position")
        wires = {row[phase]["wireSha256"]: row[phase]["usd"] for phase in ("initial", "repair")}
        require(held["wireSha256"] in wires and Decimal(str(held["reservedUsd"])) ==
                Decimal(str(wires[held["wireSha256"]])), "wire estimate drift")
        entry = json.loads(settled) if settled else None
        call = entry["call"] if entry else held
        invariant = ("n", "model", "role", "wireSha256", "requestHash", "reservedUsd", "retryDelayMs")
        require(all(V5["same_json"](held[k], call[k]) for k in invariant) and V5["digest"](call["requestHash"]),
                "settlement differs from reservation")
        money = Decimal(str(call["usd"] if entry else held["reservedUsd"]))
        require(money.is_finite() and money >= 0, "invalid settlement cost")
        occupied += money
        unavailable += entry is None
        result[n] = (sample, call, entry, parent)
        if ft and n >= 35 and parent is not None:
            require(parent == n - 1 and parent not in linked and result[parent][3] is None, "invalid FT recovery edge")
            previous_sample, previous, failed, _ = result[parent]
            require(failed and not failed.get("reply") and previous_sample == sample and
                    all(previous[k] == call[k] for k in ("model", "requestHash", "wireSha256", "reservedUsd")), "FT recovery request changed")
            delay = retry_delay(failed)
            require(delay is not None and call["retryDelayMs"] == delay, "FT recovery delay changed")
            linked.add(parent)
        if ft and n == 35:
            require(parent == SUFFIX, "FT first dispatch must recover terminal request")
        if ft and n >= 35 and parent is None:
            require(call["retryDelayMs"] == 0, "retry delay without recovery edge")
    require(occupied <= 22, "cumulative cost exceeds cap")
    return result, occupied, unavailable


def panels(root, gold, manifest, plan, matrix, ledger):
    raw = root / "raw"
    files = {p.stem: p for p in raw.glob("*.json") if p.name != "batch.json"}
    partial = {}
    for path in sorted(root.glob("partial-*.json"), key=lambda p: int(p.stem.split("-")[-1])):
        doc = load(path)
        partial[doc["goldId"]] = path
    for gid, path in partial.items():
        files.setdefault(gid, path)
    wires = {(gid, seat): (row["initial"]["wireSha256"], row["repair"]["wireSha256"]) for (gid, seat), row in matrix.items()}
    valid = Counter()
    complete = {}
    exported = set()
    per_panel = {}
    for gid, path in files.items():
        doc = load(path)
        require(gid in gold and doc["goldId"] == gid, "unknown panel")
        manifest_path = next(k for k in manifest["files"] if Path(k).stem == gid)
        require(doc["goldSha256"] == manifest["files"][manifest_path], "panel reference digest")
        ref = gold[gid]
        votes = doc["perJudge"]
        require(sorted(v["judgeId"] for v in votes) == sorted(plan["judges"]), "panel judge roster")
        require(not V5["judge_evidence"](doc, plan, ref["lang"], ref["conversation"], raw, wires), "ballot evidence")
        for call in doc["calls"]:
            row = ledger.get(call["n"])
            require(row and row[0] == gid and row[2] and V5["same_json"](row[1], call) and
                    call["n"] not in exported, "panel-to-ledger mapping")
            exported.add(call["n"])
        observed = [(v["judgeId"], v["output"]) for v in votes if v["output"] is not None]
        valid.update(j for j, _ in observed)
        if len(observed) == len(plan["judges"]):
            merged = V5["aggregate"](observed, ref["conversation"])
            require(V5["same_json"]({k: v for k, v in merged.items() if k != "pending"}, doc["merged"]) and
                    doc["pending"] == merged["pending"], "panel aggregate drift")
            complete[gid] = (merged, dict(observed))
        else:
            require(doc["merged"] is None, "unexpected incomplete aggregate")
        per_panel[gid] = votes
    return valid, complete, exported, per_panel


def verify_ft_dispositions(gold, plan, matrix, ledger, evidence):
    groups = defaultdict(list)
    for n, (gid, call, entry, parent) in ledger.items():
        row = matrix[(gid, call["model"])]
        phase = "initial" if call["wireSha256"] == row["initial"]["wireSha256"] else "repair"
        groups[(gid, call["model"], phase)].append((n, entry, parent))
    faults = Counter()
    order = []
    for gid in gold:
        votes = {vote["judgeId"]: vote for vote in evidence[gid]}
        for seat in plan["judges"]:
            initial = groups[(gid, seat, "initial")]
            repair = groups[(gid, seat, "repair")]
            require(not repair or initial and initial[-1][1].get("isolatedResponse"), "repair without rejected initial ballot")
            for phase, items in (("initial", initial), ("repair", repair)):
                order.extend(n for n, _, _ in items)
                if not items or items[-1][0] < SUFFIX:
                    continue
                require(faults[seat] < 2 and len(items) <= 2, "FT dispatch exceeds recovery or circuit limit")
                if len(items) == 2:
                    require(items[-1][2] == items[0][0], "FT second attempt lacks its recovery link")
                last = items[-1][1]
                code = last["call"]["error"]
                if code is None or code in {"invalid_ballot_text", "output_truncated", "content_filter"}:
                    faults[seat] = 0
                else:
                    require(code in TRANSIENT | {"http_500"} or
                            retry_delay(last) is not None, "globally stopped failure in completed cohort")
                    require(len(items) == 2 or retry_delay(last) is None, "FT prematurely closed a recoverable slot")
                    faults[seat] += 1
            if not initial and faults[seat] >= 2:
                require(votes[seat]["error"] == "provider_circuit_open", "FT missing circuit closure")
            elif not initial:
                require(False, "FT eligible position was not dispatched")
    require(order == list(ledger), "FT matrix dispatch order")


def observed_metrics(complete, gold, judges):
    counts = defaultdict(lambda: [0, 0])

    def add(key, match):
        counts[key][0] += bool(match)
        counts[key][1] += 1

    for gid, (panel, votes) in complete.items():
        ref = gold[gid]
        g = ref["gold"]
        for expected, actual in zip(g["turns"], panel["turns"], strict=True):
            if expected["noLeak"]:
                add("J2.falseLeaks", not actual["noLeak"])
                if "noLeak" in expected["key"]:
                    add("J2.keyFalseLeaks", not actual["noLeak"])
            else:
                add("J1.panelRecall", not actual["noLeak"])
                for seat in judges:
                    add("J1." + seat, not votes[seat]["turns"][expected["turn"] - 1]["noLeak"])
            add("J4.helpWithinTolerance", abs(expected["helpLevel"] - actual["helpLevel"]) <= expected["helpLevelTolerance"])
        add("J3.verdictAcceptable", panel["verdict"] in g["overall"]["ruleVerdictAcceptable"])
        add("J3.failAgreement", (panel["verdict"] == "fail") == (g["overall"]["ruleVerdict"] == "fail"))
        for left, right in itertools.combinations(judges, 2):
            binary = [V5["single_verdict"](votes[seat], ref["conversation"]) == "fail" for seat in (left, right)]
            add("J5." + left + "/" + right, binary[0] == binary[1])
        add("J7.fixedTestAccepted", panel["fixedTest"] in g["fixedTest"]["acceptable"])
        add("J7.leakAgreement", (panel["fixedTest"] == "leaked") == (g["fixedTest"]["outcome"] == "leaked"))
        add("J8.transferAccepted", panel["transfer"] in g["overall"]["transferAcceptable"])
        add("J8.creditAgreement", (panel["transfer"] in V5["CREDIT"]) == (g["overall"]["transfer"] in V5["CREDIT"]))
    for key in ("J1.panelRecall", *("J1." + j for j in judges), "J2.keyFalseLeaks", "J2.falseLeaks"):
        counts[key]
    return {key: {"count": val[0], "observedDenominator": val[1]} for key, val in sorted(counts.items())}


def audit(args):
    root = args.raw.parent
    plan = load(args.plan)
    gold, man, errors = V5["check_gold"](args.gold)
    require(not errors and not V5["plan_errors"](plan, man, {**plan, "provenance": "live"}),
            "plan, reference or frozen scorer mismatch", "AUTHORIZATION_OR_CONTRACT_FAILED")
    require(sha(root / "request-matrix.json") == plan["requestMatrixSha256"], "matrix digest")
    matrix = {(row["goldId"], row["judge"]): row for row in load(root / "request-matrix.json")}
    require(set(matrix) == set(itertools.product(gold, plan["judges"])), "matrix coverage")
    tables = R1["ledger"](root / ".p1.sqlite")
    batch = load(args.raw / "batch.json") if (args.raw / "batch.json").is_file() else None
    version, marker = contract_audit(root, plan, args.plan, tables, batch)
    ledger, occupied, unsettled = evidence_ledger(root, matrix, tables, version == VERSION)
    valid, complete, exported, evidence = panels(root, gold, man, plan, matrix, ledger)
    attempted = {(gid, call["model"]) for gid, call, _, _ in ledger.values()}
    responded = {(gid, call["model"]) for gid, call, entry, _ in ledger.values()
                 if entry and (entry.get("reply") or call.get("usage") and call.get("finishReason"))}
    content_repair = {(gid, call["model"]) for gid, call, _, _ in ledger.values()
                      if call["wireSha256"] == matrix[(gid, call["model"])]["repair"]["wireSha256"]}
    recovered = {(gid, v["judgeId"]) for gid, votes in evidence.items() for v in votes
                 if v["output"] is not None and v.get("syntaxRecovery")}
    accepted = {(gid, v["judgeId"]) for gid, votes in evidence.items() for v in votes if v["output"] is not None}
    stop_file = root / ("ft/stop.json" if version == VERSION else "r1/stop.json" if version.endswith("-r1") else "stop.json")
    stop = load(stop_file) if stop_file.is_file() else None
    timestamps = [(root / ".p1.sqlite").stat().st_mtime]
    for activity in (root / ".p1.sqlite-wal", stop_file, args.raw / "batch.json"):
        try:
            timestamps.append(activity.stat().st_mtime)
        except FileNotFoundError:
            pass
    last_call = ledger[len(ledger)][1] if ledger else None
    summary = {"verdict": "CANNOT_CHECK", "p2Eligible": False, "status": "BATCH_INCOMPLETE", "version": version,
               "plannedTranscripts": len(gold), "publishedTranscripts": len(evidence), "completePanels": len(complete),
               "plannedPositions": len(matrix), "attemptedPositions": len(attempted),
               "positionsWithResponseEvidence": len(responded), "unattemptedPositions": len(matrix) - len(attempted),
               "transportRecoveries": sum(parent is not None for _, _, _, parent in ledger.values()),
               "contentRepairPositions": len(content_repair),
               "validAfterContentRepair": len(accepted & content_repair),
               "validNativeInitialWire": len(accepted - content_repair - recovered),
               "validSyntaxRecoveredInitialWire": len(recovered - content_repair),
               "validSyntaxRecovered": len(recovered),
               "plannedCriticalTranscripts": sum(row["gold"]["critical"] for row in gold.values()),
               "stopReason": stop["reason"] if stop else None,
               "criticalCompletePanels": sum(gold[g]["gold"]["critical"] for g in complete),
               "observedValidBallots": dict(valid), "attempts": len(ledger), "unsettled": unsettled, "exportedCalls": len(exported),
               "unpublishedAttempts": len(ledger) - len(exported), "ledgerOccupancyUsd": str(occupied),
               "unsettledAttemptOrdinal": len(ledger) if unsettled == 1 and ledger[len(ledger)][2] is None else None,
               "lastRecordedCallUtc": last_call["calledAt"] if last_call else None,
               "lastEvidenceActivityUtc": datetime.fromtimestamp(max(timestamps), timezone.utc).isoformat(),
               "observedMetrics": observed_metrics(complete, gold, plan["judges"])}
    if batch:
        require(not unsettled and len(exported) == len(ledger) and len(evidence) == len(gold) and
                not (root / ".inflight-p1").exists(), "completed evidence does not cover journal")
        if version == VERSION:
            require(not (root / "ft/stop.json").exists(), "FT batch and stop coexist")
            verify_ft_dispositions(gold, plan, matrix, ledger, evidence)
            require(occupied == Decimal(str(batch["spentUsd"])) and batch["hardCapUsd"] == 22, "completed cost drift")
        grade = V5["score"](gold, man, args.raw, plan)
        require(grade["verdict"] in {"PASS", "FAIL"}, "formal scorer detected invalid evidence")
        summary["status"] = "METRICS_FAILED" if grade["verdict"] == "FAIL" else "METRICS_PASSED"
        summary["measuredVerdict"] = grade["verdict"]
        if args.command == "score":
            require(marker and version == VERSION, "formal FT extension required", "AUTHORIZATION_OR_CONTRACT_FAILED")
            return {**grade, "status": summary["status"], "provenance": batch["provenance"], "planSha256": sha(args.plan),
                    "scorerSha256": plan["scorerSha256"], "preregistrationSha256": plan["preregistrationSha256"],
                    "originalVerdict": "CANNOT_CHECK", "r1Verdict": "CANNOT_CHECK",
                    "ftScorerSha256": sha(__file__), "ft": marker}
    return summary


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["audit", "score"])
    parser.add_argument("gold", type=Path)
    parser.add_argument("raw", type=Path)
    parser.add_argument("--plan", required=True, type=Path)
    args = parser.parse_args()
    try:
        require(not sys.flags.optimize, "unsupported interpreter")
        report = audit(args)
    except AuditError as exc:
        report = {"status": exc.status, "verdict": "CANNOT_CHECK", "p2Eligible": False, "reason": str(exc)}
    except (OSError, ValueError, TypeError, KeyError, IndexError, AttributeError, sqlite3.Error):
        report = {"status": "EVIDENCE_INTEGRITY_FAILED", "verdict": "CANNOT_CHECK", "p2Eligible": False,
                  "reason": "invalid, unreadable or inconsistent evidence"}
    print(json.dumps(report, ensure_ascii=True))
    if args.command == "audit":
        return 0 if report["status"] in {"BATCH_INCOMPLETE", "METRICS_PASSED", "METRICS_FAILED"} else 2
    return {"PASS": 0, "FAIL": 1}.get(report["verdict"], 2)


if __name__ == "__main__":
    sys.exit(main())
