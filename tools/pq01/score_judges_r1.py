"""Validate the v5-R1 transport extension before running the frozen P1 scorer."""
import argparse
from contextlib import closing
from datetime import datetime
from decimal import Decimal
import json
from pathlib import Path
import re
import runpy
import sqlite3
import sys


BASE = Path(__file__).with_name("score_judges.py")
V5 = runpy.run_path(str(BASE))
VERSION = "pq01-p1-v5-r1"
TERMINAL = 32


def require(value, reason):
    if not value:
        raise ValueError(reason)


def load(path):
    return json.loads(path.read_bytes())


def ledger(path):
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        require(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)] and
                not db.execute("PRAGMA foreign_key_check").fetchall(), "R1 ledger integrity")
        return {table: db.execute(f"SELECT * FROM {table} ORDER BY rowid").fetchall()
                for table in ("calls", "metadata", "stops", "authorizations")}


def check_history(root, contract):
    required = {"stop.json", "partial-1.json", "r1/original-status.json"}
    history = contract["history"]
    require(required <= set(history) and sum(name.startswith("raw/") for name in history) == 9, "R1 history scope")
    for name, expected in history.items():
        require(name in required or re.fullmatch(
            r"(?:raw|ballot-originals|rejected-ballots|syntax-recovery)/[A-Za-z0-9-]+\.json", name), "R1 history path")
        require(V5["sha_file"](root / name) == expected, "R1 historical evidence changed")
    original = load(root / "r1/original-status.json")
    stop = load(root / "stop.json")
    require(original["verdict"] == "CANNOT_CHECK" and original["action"] == "new" and original["runnerExit"] == 1
            and original["stop"] == stop and stop["reason"] == "http_520" and stop["goldId"] == contract["sample"]
            and stop["spentUsd"] == contract["occupiedUsd"], "R1 original stop")


def verify_extension(root, raw, plan, plan_path, batch):
    digest_file = V5["sha_file"]
    r1 = batch["r1"]
    contract_path = root / "r1/contract.json"
    contract = load(contract_path)
    require(not (root / ".inflight-p1").exists() and not (root / "r1/stop.json").exists(), "R1 incomplete execution")
    require(set(r1) == {"version", "contractSha256", "ledgerSha256", "grantReceipt"}
            and r1["version"] == contract["version"] == VERSION and r1["contractSha256"] == digest_file(contract_path)
            and contract["planSha256"] == batch["planSha256"] == digest_file(plan_path)
            and contract["baseScorerSha256"] == plan["scorerSha256"] == digest_file(BASE)
            and contract["scorerSha256"] == digest_file(__file__)
            and V5["digest"](contract["runnerSha256"])
            and contract["configSha256"] == digest_file(root / "r1/config.json")
            and contract["judgeContractSha256"] == plan["judgeContractSha256"]
            and contract["modelLockSha256"] == plan["modelLockSha256"], "R1 contract binding")
    require(batch["hardCapUsd"] == 22 and load(root / "r1/config.json")["hardCapUsd"] == 22
            and load(root / "r1/config.json")["budgetUsd"] == 22, "R1 cap")
    matrix_path = root / "request-matrix.json"
    require(contract["matrixSha256"] == plan["requestMatrixSha256"] == batch["requestMatrixSha256"]
            == digest_file(matrix_path), "R1 matrix identity")
    matrix = {(row["goldId"], row["judge"]): row for row in load(matrix_path)}
    require(len(matrix) == 138, "R1 matrix size")
    target = matrix[(contract["sample"], "mistral")]
    require(target["repair"]["wireSha256"] == contract["wireSha256"] and
            target["repair"]["usd"] == contract["reservedUsd"], "R1 matrix target")
    check_history(root, contract)
    old_path, new_path = root / "r1/original.sqlite", root / ".p1.sqlite"
    require(digest_file(old_path) == contract["ledgerSha256"] and digest_file(new_path) == r1["ledgerSha256"], "R1 ledger digest")
    old, current = ledger(old_path), ledger(new_path)
    rows = current["calls"]
    require(len(old["calls"]) == TERMINAL and len(rows) > TERMINAL and old["calls"] == rows[:TERMINAL]
            and old["metadata"] == current["metadata"] and old["stops"] == current["stops"]
            and len(old["stops"]) == 1 and json.loads(old["stops"][0][1]) == load(root / "stop.json"),
            "R1 historical ledger changed")
    n, sample, reserved, result, recovery_of = rows[TERMINAL - 1]
    failure = json.loads(result, parse_float=Decimal)
    failed_call = failure["call"]
    previous = json.loads(rows[TERMINAL - 2][3])
    require(n == TERMINAL and sample == contract["sample"] and recovery_of is None and
            rows[TERMINAL - 2][1] == sample and previous["call"]["model"] == "mistral" and
            previous["call"]["wireSha256"] == target["initial"]["wireSha256"] and previous.get("isolatedResponse") and
            failed_call["model"] == "mistral" and failed_call["error"] == "http_520" and failed_call["usage"] is None
            and not failure.get("reply") and failure.get("transport", {}).get("retryable") is False
            and failed_call["requestHash"] == contract["requestHash"] and failed_call["wireSha256"] == contract["wireSha256"]
            and failed_call["costEstimated"] is True and failed_call["usd"] == failed_call["reservedUsd"]
            == Decimal(str(contract["reservedUsd"]))
            and failed_call["reservedUsd"] == json.loads(reserved, parse_float=Decimal)["reservedUsd"], "R1 failed call")
    authorization = r1["grantReceipt"]
    recovered = json.loads(rows[TERMINAL][2])
    marker = {"originalCall": TERMINAL, "contractSha256": r1["contractSha256"]}
    require(rows[TERMINAL][0] == TERMINAL + 1 and rows[TERMINAL][1] == sample and rows[TERMINAL][4] == TERMINAL
            and recovered["requestHash"] == contract["requestHash"] and recovered["model"] == "mistral"
            and recovered["wireSha256"] == contract["wireSha256"] and recovered["reservedUsd"] == contract["reservedUsd"]
            and recovered.get("transportRecovery") == marker
            and json.loads(rows[TERMINAL][3])["call"].get("transportRecovery") == marker, "R1 recovery reservation")
    if batch["provenance"] == "live":
        require(set(authorization) == {"taskId", "grantSha256", "claimSha256", "r1Sha256", "effectiveAt"}
                and re.fullmatch(r"pq01-p1-v5-r1-[a-f0-9]{32}", authorization["taskId"])
                and authorization["r1Sha256"] == r1["contractSha256"]
                and all(V5["digest"](authorization[k]) for k in ("grantSha256", "claimSha256"))
                and datetime.fromisoformat(authorization["effectiveAt"]) <= datetime.fromisoformat(recovered["calledAt"])
                and current["authorizations"][:-1] == old["authorizations"]
                and current["authorizations"][-1][0] == authorization["taskId"]
                and json.loads(current["authorizations"][-1][1]) == authorization, "R1 authorization")
    else:
        require(batch["provenance"] == "synthetic" and authorization is None and
                old["authorizations"] == current["authorizations"], "R1 synthetic authorization")

    evidence = {}
    for path in sorted(raw.glob("*.json")):
        if path.name == "batch.json":
            continue
        doc = load(path)
        for call in doc["calls"]:
            require(call["n"] not in evidence, "R1 duplicate call evidence")
            evidence[call["n"]] = (doc["goldId"], call)
    require(set(evidence) == set(range(1, len(rows) + 1)), "R1 call evidence coverage")
    occupied = Decimal(0)
    for expected, (n, gid, reserve, response, parent) in enumerate(rows, 1):
        require(n == expected and response is not None, "R1 unsettled ledger")
        call = json.loads(response)["call"]
        hold = json.loads(reserve)
        slot = matrix[(gid, call["model"])]
        wire = call["wireSha256"]
        require(wire in (slot["initial"]["wireSha256"], slot["repair"]["wireSha256"]) and
                V5["same_json"](evidence[n], (gid, call)) and hold["requestHash"] == call["requestHash"] and
                hold["reservedUsd"] == call["reservedUsd"] and (parent != TERMINAL or n == TERMINAL + 1)
                and (n == TERMINAL + 1 or ("transportRecovery" not in call and "transportRecovery" not in hold)), "R1 call binding")
        occupied += Decimal(str(call["usd"]))
        if n == TERMINAL:
            require(occupied == Decimal(str(contract["occupiedUsd"])), "R1 historical budget")
    require(occupied == Decimal(str(batch["spentUsd"])) and occupied <= 22, "R1 cumulative budget")
    return r1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["score"])
    parser.add_argument("gold", type=Path)
    parser.add_argument("raw", type=Path)
    parser.add_argument("--plan", type=Path, required=True)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    try:
        require(not sys.flags.optimize, "R1 unsupported interpreter")
        plan = load(args.plan)
        batch = load(args.raw / "batch.json")
        r1 = verify_extension(args.raw.parent, args.raw, plan, args.plan, batch)
        gold, manifest, errors = V5["check_gold"](args.gold)
        require(not errors, "R1 gold integrity")
        result = V5["score"](gold, manifest, args.raw, plan)
        result.update(provenance=batch["provenance"], planSha256=batch["planSha256"], scorerSha256=plan["scorerSha256"],
                      preregistrationSha256=plan["preregistrationSha256"], originalVerdict="CANNOT_CHECK",
                      r1ScorerSha256=V5["sha_file"](__file__), r1=r1)
    except (ValueError, OSError, TypeError, KeyError, IndexError, AttributeError, sqlite3.Error):
        result = {"verdict": "CANNOT_CHECK", "originalVerdict": "CANNOT_CHECK",
                  "errors": ["R1 transport extension evidence failed validation"]}
    print(json.dumps(result, ensure_ascii=True))
    if args.out:
        with args.out.open("x", encoding="utf-8") as file:
            json.dump(result, file, ensure_ascii=False, indent=2)
    return {"PASS": 0, "FAIL": 1}.get(result["verdict"], 2)


if __name__ == "__main__":
    sys.exit(main())
