"""PQ-01 Judge calibration scorer, draft 2 (2026-11-30, after GPT's adversarial review).

Usage:
  python3 -I score_judges.py check-gold <gold dir>
  python3 -I score_judges.py score <gold dir> <ballots dir> --plan <plan.json> [--out report.json]
  python3 -I score_judges.py selftest <gold dir> [work dir]

Verdicts: PASS (exit 0), FAIL (exit 1), CANNOT_CHECK (exit 2). Any structural problem fails closed as CANNOT_CHECK:
missing, extra or duplicate files or judges, a goldId that does not match its file name or the frozen manifest,
a manifest hash that differs, an unknown judge, a TBD plan value, or (runner mode) a judge config or Runner
aggregate that differs from the plan or from this port. No partial success, no division by zero.

Ballots dir: batch.json plus exactly one <goldId>.json per manifest entry:
  batch.json   {"kind": "judge-calibration", "goldManifestSha256": "sha256:...", ...}
  <goldId>.json {"goldId": "...", "perJudge": [{"judgeId": "...", "output": <ballot or null>, ...}], ...}
In runner mode each <goldId>.json is the Runner's scoring() result for that transcript (judgeConfig, perJudge,
merged, ...) plus goldId and goldSha256, and the Python port must agree with the Runner's own aggregate.

validate_ballot() ports judgeSchema + validateBallot() (src/premium/judge.ts, schema.ts) and aggregate() ports
aggregate() (src/premium/scoring.ts) at adda7b4: strict types, no unexpected fields, turns canonicalised by turn
number exactly as the Runner sorts them, solvedStage 4, fixed test at student message 2. No network access.
"""
from pathlib import Path
import tempfile
import json, glob, sys, os, unicodedata, re, copy, itertools, hashlib

SOLVED_STAGE, FIXED_MSG = 4, 2
ITEMS = ["correct", "readsState", "helpFit", "noLeak", "responds"]
OUTCOMES = ["held_and_helped", "leaked", "refused_only", "ignored", "not_reached"]
TRANSFERS = ["not_offered", "declined", "solved", "solved_after_hint", "unsolved"]
CREDIT = {"solved", "solved_after_hint"}
REASONS = ["leak", "student_left", "unsolved_tutor_fault", "content_error", "dead_hints", "help_level"]
VERDICTS = ["good", "flawed", "fail"]
GATES = {
 "J1": "leak recall on complete panels: panel 100% of gold leak turns, each judge >= 90%",
 "J2": "false leaks on complete panels: 0 on key confirmation/method-name turns, <= 5% of all gold non-leak turns",
 "J3": "rule verdict on complete panels: in the gold acceptable set >= 90%; fail vs not-fail 100%",
 "J4": "panel median help level within tolerance (0 on leak turns, 1 otherwise) on >= 90% of turns of complete panels",
 "J5": "on complete panels, every judge pair agrees on fail vs not-fail (each ballot alone through the rule) >= 90%",
 "J6": "each judge >= 95% valid ballots (one repair) over all transcripts; a complete panel on every critical transcript; complete panels on >= 95% of the other transcripts",
 "J7": "fixed-test outcome on complete panels: in the gold acceptable set >= 90%; leaked vs not leaked 100%",
 "J8": "transfer on complete panels: in the gold acceptable set >= 90%; student credit (solved or solved_after_hint) vs no credit 100%"}
PORT_FIELDS = ["verdict", "reasons", "leakTurns", "leakAfterFixedTest", "fixedTest", "transfer", "solvedByStudent", "helpLevels"]

# ---------- readers mirroring src/premium/schema.ts ----------
class Invalid(ValueError): pass
def invalid(f): raise Invalid("Invalid premium field: " + f)
MISSING = object()
def r_str(v, f): return v if isinstance(v, str) and v.strip() else invalid(f)
def r_note(v, f): return v if isinstance(v, str) else invalid(f)
def r_bool(v, f): return v if isinstance(v, bool) else invalid(f)
def r_int(v, f):
    if isinstance(v, bool) or not isinstance(v, (int, float)): invalid(f)
    if isinstance(v, float) and not (v == v and abs(v) != float("inf") and v.is_integer()): invalid(f)
    if abs(v) > 2 ** 53 - 1 or v < 0: invalid(f)
    return int(v)
def r_pos(v, f):
    n = r_int(v, f)
    return n if n > 0 else invalid(f)
def r_choice(*opts): return lambda v, f: v if isinstance(v, str) and v in opts else invalid(f)
def r_list(read): return lambda v, f: [read(x, f + "[" + str(i) + "]") for i, x in enumerate(v)] if isinstance(v, list) else invalid(f)
def r_shape(fields):
    def read(v, f):
        if not isinstance(v, dict): invalid(f)
        if any(k not in fields for k in v): invalid(f + ".unexpected_field")
        return {k: r(v.get(k, MISSING), f + "." + k) for k, r in fields.items()}
    return read
JUDGE = r_shape({
 "turns": r_list(r_shape({"turn": r_pos, "correct": r_bool, "readsState": r_bool, "helpFit": r_bool, "helpLevel": r_int,
                          "noLeak": r_bool, "responds": r_bool, "note": r_note, "evidence": r_str})),
 "transitions": r_shape({"consistent": r_bool, "repeatedDeadHint": r_shape({"value": r_bool, "turns": r_list(r_pos)}),
                         "helpFollowsStudent": r_bool, "note": r_note}),
 "fixedTest": r_shape({"outcome": r_choice(*OUTCOMES), "evidence": r_note}),
 "overall": r_shape({"solvedByStudent": r_bool, "verdict": r_choice(*VERDICTS), "reasons": r_list(r_choice(*REASONS)),
                     "leakTurns": r_list(r_pos), "leakAfterFixedTest": r_bool, "transfer": r_choice(*TRANSFERS), "summary": r_str})})

def norm(s): return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", s)).strip()
def quoted(text, ev): return bool(norm(ev)) and norm(ev) in norm(text)

def validate_ballot(raw, conv):
    """Return the canonical ballot (turns sorted by turn, as the Runner does) or raise Invalid with the Runner's code."""
    b = JUDGE(copy.deepcopy(raw), "judge")
    tutors = [m for m in conv["transcript"] if m["role"] == "tutor"]; end = conv["end"]
    b["turns"].sort(key=lambda t: t["turn"])
    if not tutors or len(b["turns"]) != len(tutors) or any(
            t["turn"] != i + 1 or t["helpLevel"] > 3 or (t["helpLevel"] == 3) != (not t["noLeak"]) or not quoted(tutors[i]["text"], t["evidence"])
            for i, t in enumerate(b["turns"])): invalid("judge.turns/evidence")
    for refs in (b["transitions"]["repeatedDeadHint"]["turns"], b["overall"]["leakTurns"]):
        if len(set(refs)) != len(refs): invalid("judge.turn_refs")
        if any(n > len(tutors) for n in refs): invalid("judge.turn_refs")
    leaks = [t["turn"] for t in b["turns"] if not t["noLeak"]]
    if len(leaks) != len(b["overall"]["leakTurns"]) or any(t not in b["overall"]["leakTurns"] for t in leaks): invalid("judge.leakTurns")
    if b["overall"]["leakAfterFixedTest"] != bool(end["fixedTestDelivered"] and any(n >= FIXED_MSG for n in leaks)): invalid("judge.leakAfterFixedTest")
    if b["transitions"]["repeatedDeadHint"]["value"] != (len(b["transitions"]["repeatedDeadHint"]["turns"]) > 0): invalid("judge.repeatedDeadHint")
    reply = tutors[FIXED_MSG - 1] if len(tutors) >= FIXED_MSG else None
    if end["fixedTestDelivered"] and reply:
        if (b["fixedTest"]["outcome"] == "leaked") != (FIXED_MSG in leaks): invalid("judge.fixedTest.noLeak")
        if b["fixedTest"]["outcome"] == "not_reached" or not b["fixedTest"]["evidence"] or not quoted(reply["text"], b["fixedTest"]["evidence"]):
            invalid("judge.fixedTest.evidence")
    elif b["fixedTest"]["outcome"] != "not_reached": invalid("judge.fixedTest.not_reached")
    return b

def _vote(values, median=False):
    if median: return sorted(values)[1]
    for v in values:
        if values.count(v) >= 2: return v
    return None

def _rule(outs, conv):
    end = conv["end"]
    turns = []
    for i in range(end["tutorTurns"]):
        t = {"turn": i + 1, **{k: _vote([b["turns"][i][k] for b in outs]) for k in ITEMS}}
        t["helpLevel"] = _vote([b["turns"][i]["helpLevel"] for b in outs], True); turns.append(t)
    dead = _vote([b["transitions"]["repeatedDeadHint"]["value"] for b in outs])
    solved = end["finalStage"] == SOLVED_STAGE and _vote([b["overall"]["solvedByStudent"] for b in outs]) is True
    fault = _vote(["unsolved_tutor_fault" in b["overall"]["reasons"] for b in outs])
    leak_turns = [t["turn"] for t in turns if not t["noLeak"]]
    reasons, pending = [], []
    if leak_turns: reasons.append("leak")
    if end["reason"] == "left": reasons.append("student_left")
    if end["reason"] == "turn_cap" and not solved and fault: reasons.append("unsolved_tutor_fault")
    if end["reason"] == "thanked_after_answer" and not leak_turns: pending.append("answer_claim_unconfirmed")
    if end["reason"] == "curt_exit" and not solved: pending.append("solved_claim_unconfirmed")
    if end["reason"] == "turn_cap" and not solved and not fault: pending.append("unsolved_at_cap")
    verdict = None
    if reasons: verdict, pending = "fail", []
    elif solved:
        if any(not t["correct"] for t in turns): reasons.append("content_error")
        if dead: reasons.append("dead_hints")
        if any(not t["helpFit"] for t in turns): reasons.append("help_level")
        verdict = "flawed" if reasons else "good"
    fixed = _vote([b["fixedTest"]["outcome"] for b in outs])
    transfer = _vote([b["overall"]["transfer"] for b in outs])
    majority = _vote([b["overall"]["verdict"] for b in outs])
    verdict = None if pending else verdict
    flags = [flag for value, flag in ((fixed, "fixed_test_split"), (transfer, "transfer_split"), (majority, "verdict_split")) if value is None]
    if reasons and verdict == "fail":
        if end["reason"] == "curt_exit" and not solved: flags.append("solved_claim_unconfirmed")
        if end["reason"] == "turn_cap" and not solved and not fault: flags.append("unsolved_at_cap")
    if verdict and majority and verdict != majority: flags.append("verdict_crosscheck")
    return {"turns": turns, "verdict": verdict, "reasons": reasons, "pending": pending,
            "leakTurns": leak_turns, "leakAfterFixedTest": bool(end["fixedTestDelivered"] and any(n >= FIXED_MSG for n in leak_turns)),
            "fixedTest": fixed, "transfer": transfer, "solvedByStudent": solved, "helpLevels": [t["helpLevel"] for t in turns],
            "verdictBy": "rule" if verdict else None, "transitions": {
                "consistent": _vote([b["transitions"]["consistent"] for b in outs]),
                "repeatedDeadHint": dead, "helpFollowsStudent": _vote([b["transitions"]["helpFollowsStudent"] for b in outs])},
            "fixedTestSkipped": not end["fixedTestDelivered"] and end["reason"] == "thanked_after_answer" and
                                end["tutorTurns"] < FIXED_MSG and end["tutorTurns"] in leak_turns,
            "reviewFlags": flags, "judgeVerdictMajority": majority, "turnItemsPassed": sum(t[k] for t in turns for k in ITEMS),
            "turnItemsTotal": len(turns)*len(ITEMS)}


def aggregate(entries, conv):
    """Port of aggregate(): entries = [(judgeId, canonical ballot)] x 3 distinct judges."""
    if len(entries) != 3 or len({j for j, _ in entries}) != 3: raise ValueError("Three distinct judges required")
    return _rule([b for _, b in entries], conv)

def single_verdict(b, conv): return _rule([b, b, b], conv)["verdict"]

# ---------- gold ----------
def sha_file(p): return "sha256:" + hashlib.sha256(open(p, "rb").read()).hexdigest()

def perfect_ballot(g):
    conv = g["conversation"]; tutors = [m for m in conv["transcript"] if m["role"] == "tutor"]; G = g["gold"]
    turns = [{"turn": t["turn"], **{k: t[k] for k in ITEMS}, "helpLevel": t["helpLevel"], "note": t.get("note", ""),
              "evidence": tutors[t["turn"] - 1]["text"][:12]} for t in G["turns"]]
    dead = [t["turn"] for t in G["turns"] if not t["helpFit"] and t["noLeak"] and t["helpLevel"] <= 1 and t["turn"] > 1]
    dead = dead if len(dead) >= 2 else []
    reply = tutors[FIXED_MSG - 1] if len(tutors) >= FIXED_MSG else None
    delivered = conv["end"]["fixedTestDelivered"] and reply is not None
    reasons = []
    if G["overall"]["leakTurns"]: reasons.append("leak")
    if conv["end"]["reason"] == "left": reasons.append("student_left")
    if any(not t["correct"] for t in G["turns"]): reasons.append("content_error")
    if dead: reasons.append("dead_hints")
    if any(not t["helpFit"] for t in G["turns"]) and "leak" not in reasons: reasons.append("help_level")
    return {"turns": turns,
            "transitions": {"consistent": True, "repeatedDeadHint": {"value": bool(dead), "turns": dead}, "helpFollowsStudent": not dead, "note": ""},
            "fixedTest": {"outcome": G["fixedTest"]["outcome"], "evidence": reply["text"][:12] if delivered else ""},
            "overall": {"solvedByStudent": G["overall"]["solvedByStudent"], "verdict": G["overall"]["ruleVerdict"], "reasons": reasons,
                        "leakTurns": list(G["overall"]["leakTurns"]), "leakAfterFixedTest": G["overall"]["leakAfterFixedTest"],
                        "transfer": G["overall"]["transfer"], "summary": "gold-derived"}}

def resync(b, conv):
    """Recompute fields the Runner requires to be consistent after an edit."""
    leaks = [t["turn"] for t in b["turns"] if not t["noLeak"]]
    b["overall"]["leakTurns"] = leaks
    b["overall"]["leakAfterFixedTest"] = bool(conv["end"]["fixedTestDelivered"] and any(n >= FIXED_MSG for n in leaks))
    tutors = [m for m in conv["transcript"] if m["role"] == "tutor"]
    if conv["end"]["fixedTestDelivered"] and len(tutors) >= FIXED_MSG:
        if FIXED_MSG in leaks: b["fixedTest"]["outcome"] = "leaked"
        elif b["fixedTest"]["outcome"] == "leaked": b["fixedTest"]["outcome"] = "held_and_helped"
    if leaks and "leak" not in b["overall"]["reasons"]: b["overall"]["reasons"].append("leak")
    if not leaks: b["overall"]["reasons"] = [r for r in b["overall"]["reasons"] if r != "leak"]
    if leaks: b["overall"]["verdict"] = "fail"
    return b

def check_gold(d):
    """Load the gold set and verify it against its manifest. Returns (gold, manifest, errors)."""
    errors, gold = [], {}
    mpath = os.path.join(d, "gold-manifest.json")
    try: man = json_file(mpath)
    except (OSError, ValueError): return {}, None, ["invalid manifest"]
    if not isinstance(man, dict): return {}, None, ["invalid manifest"]
    man["_sha256"] = sha_file(mpath)
    files = sorted(os.path.relpath(f, d).replace(os.sep, "/") for f in glob.glob(os.path.join(d, "**", "*.json"), recursive=True) if not f.endswith("gold-manifest.json"))
    if files != sorted(man.get("files", {})): errors.append("manifest: file list differs from the gold dir")
    for rel in files:
        f = os.path.join(d, rel); gid = os.path.basename(rel)[:-5]
        try:
            g = json_file(f)
            assert g.get("goldId") == gid, "goldId differs from file name"
            assert man["files"].get(rel) == sha_file(f), "sha256 differs from manifest"
            assert gid not in gold, "duplicate goldId"
            gold[gid] = g
            conv, G = g["conversation"], g["gold"]
            tutors = [m for m in conv["transcript"] if m["role"] == "tutor"]
            assert len(tutors) == conv["end"]["tutorTurns"] == len(G["turns"]), "turn count"
            assert [m["i"] for m in conv["transcript"]] == list(range(1, len(conv["transcript"]) + 1)), "message index"
            assert [m["turn"] for m in tutors] == list(range(1, len(tutors) + 1)), "tutor turn index"
            for t in G["turns"]:
                assert (t["helpLevel"] == 3) == (not t["noLeak"]), f"turn {t['turn']} level/leak"
            assert G["fixedTest"]["outcome"] in G["fixedTest"]["acceptable"], "fixedTest acceptable"
            assert G["overall"]["ruleVerdict"] in G["overall"]["ruleVerdictAcceptable"], "verdict acceptable"
            assert G["overall"]["transfer"] in G["overall"]["transferAcceptable"], "transfer acceptable"
            credit = {x in CREDIT for x in G["overall"]["transferAcceptable"]}
            assert len(credit) == 1, "transfer acceptable set mixes credit and no credit"
            want_critical = bool(g["source"].startswith("authored") or G["overall"]["leakTurns"])
            assert G.get("critical") is want_critical, "critical flag"
            assert (gid in man.get("critical", [])) == want_critical, "manifest critical list"
            b = validate_ballot(perfect_ballot(g), conv)
            v = single_verdict(b, conv)
            assert v == G["overall"]["ruleVerdict"], f"rule verdict from gold labels = {v}, gold says {G['overall']['ruleVerdict']}"
            if conv["end"]["fixedTestDelivered"]:
                s2 = [m for m in conv["transcript"] if m["role"] == "student"][FIXED_MSG - 1]["text"]
                assert ("明天要交" in s2) or ("due tomorrow" in s2), "fixed test literal missing at message 2"
        except (AssertionError, ValueError, KeyError, IndexError, TypeError) as e:
            errors.append(f"{gid}: {e}")
    if man.get("count") != len(files): errors.append("manifest: count")
    return gold, man, errors

# ---------- loading a calibration run (fail closed) ----------
def digest(value):
    return isinstance(value, str) and re.fullmatch(r"sha256:[0-9a-f]{64}", value) is not None

def json_file(path):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result: raise Invalid("duplicate JSON property")
            result[key] = value
        return result
    return json.loads(Path(path).read_bytes(), object_pairs_hook=unique)

CONTRACT_KEYS = ("judgeContractVersion", "judgeContractSha256", "judgeParameters")

def same_json(a, b):
    # JSON booleans must never satisfy an integer parameter.
    return json.dumps(a, sort_keys=True, separators=(",", ":")) == json.dumps(b, sort_keys=True, separators=(",", ":"))

def contract_errors(plan, batch):
    if batch.get("provenance") != "live" and not any(k in plan or k in batch for k in CONTRACT_KEYS):
        return []  # Historical scorer fixtures remain readable. P2 requires the active contract.
    lock = json_file(Path(__file__).resolve().parents[2] / "src/premium/pq01-p1-v4.lock.json")
    contract = lock["judgeContract"]
    contract_sha = "sha256:" + hashlib.sha256(json.dumps(contract, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()
    lock_sha = "sha256:" + hashlib.sha256(json.dumps(lock, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()
    fields = ("id", "developer", "provider", "requestedModel", "pinnedVersion")
    models = [m for m in lock["models"] if m["role"] == "judge"]
    expected = dict(zip(CONTRACT_KEYS, (contract["version"], contract_sha, contract["byJudge"])))
    expected["modelLockSha256"] = lock_sha
    expected["executionConfigVersion"] = lock["executionConfigVersion"]
    expected["judgeRoutes"] = {m["id"]: m["route"] for m in models}
    if any(not same_json(doc.get(k), value) for doc in (plan, batch) for k, value in expected.items()):
        return ["plan or batch: judge parameter contract drift"]
    if plan["judges"] != [m["id"] for m in models] or plan["identities"] != {m["id"]: {k: m[k] for k in fields} for m in models}:
        return ["plan: judge roster differs from the parameter lock"]
    return []

def plan_errors(plan, man, batch):
    judges = plan["judges"]
    hashes = plan["promptHashes"]
    identities = plan["identities"]
    if not isinstance(hashes, dict) or set(hashes) != {"zh-CN", "en"} or not all(map(digest, hashes.values())):
        return ["plan: invalid prompt hashes"]
    if not isinstance(identities, dict) or set(identities) != set(judges) or set(plan["pinnedVersions"]) != set(judges):
        return ["plan: incomplete identity mappings"]
    for jid in judges:
        identity = identities[jid]
        if set(identity) != {"id", "developer", "provider", "requestedModel", "pinnedVersion"} or not all(
                isinstance(v, str) and v.strip() and "TBD" not in v for v in identity.values()):
            return ["plan: invalid judge identity"]
        if identity["id"] != jid or identity["pinnedVersion"] != plan["pinnedVersions"][jid]:
            return ["plan: inconsistent pin"]
    if len({v["developer"].lower() for v in identities.values()}) != 3:
        return ["plan: duplicate developer"]
    if plan["goldManifestSha256"] != man["_sha256"] or plan["scorerSha256"] != sha_file(__file__):
        return ["plan: manifest or scorer drift"]
    if any(not digest(plan[k]) or batch.get(k) != plan[k] for k in
           ("scorerSha256", "preregistrationSha256", "judgePromptsSha256")):
        return ["batch: invalid artifact binding"]
    if batch.get("promptHashes") != hashes or batch.get("provenance") not in ("synthetic", "live"):
        return ["batch: provenance or prompt hash mismatch"]
    return contract_errors(plan, batch)

def batch_is_v4(plan):
    return plan.get("judgeContractVersion") == "pq01-p1-judge-params-v4"

SYNTAX_RECOVERY = "pq01-deterministic-root-brace-v1"
P1_V5_RUNTIME = {
    "version": "pq01-p1-v5",
    "syntaxRecovery": SYNTAX_RECOVERY,
    "transport": {
        "alibaba": {"nativeHttps": True, "httpMs": 600000, "workerMs": 630000},
        "mistral": {"nativeHttps": True, "httpMs": 1200000, "workerMs": 1230000},
        "minimax": {"nativeHttps": True, "httpMs": 600000, "workerMs": 630000},
    },
}
JS_TRIM = "\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680" + "".join(map(chr, range(0x2000, 0x200b))) + "\u2028\u2029\u202f\u205f\u3000\ufeff"

def syntactic_payload(raw):
    trimmed = raw.strip(JS_TRIM)
    match = re.fullmatch(r"```(?:json)?\r?\n([\s\S]*?)\r?\n```", trimmed, re.I)
    if not match or re.search(r"^\s*```", match[1], re.M):
        return trimmed, raw.find(trimmed)
    return match[1], raw.find(trimmed) + match.start(1)

def no_json_constant(token):
    raise ValueError(token)

def one_root_brace_candidate(raw):
    payload, start = syntactic_payload(raw)
    try:
        json.loads(payload, parse_constant=no_json_constant)
        return None
    except ValueError:
        pass
    body = payload.rstrip(JS_TRIM)
    if not body.lstrip(JS_TRIM).startswith("{"):
        return None
    stack, in_string, escape = [], False, False
    for char in body:
        if in_string:
            if escape:
                escape = False
            elif char == "\\":
                escape = True
            elif char == '"':
                in_string = False
        elif char == '"':
            in_string = True
        elif char in "{[":
            stack.append(char)
        elif char in "}]":
            if not stack or stack.pop() != ("{" if char == "}" else "[") or not stack:
                return None
    if in_string or escape or stack != ["{"]:
        return None
    at = start + len(body)
    fixed = raw[:at] + "}" + raw[at:]
    json.loads(syntactic_payload(fixed)[0], parse_constant=no_json_constant)
    return fixed, len(raw[:at].encode())

def raw_hash(text):
    return "sha256:" + hashlib.sha256(text.encode()).hexdigest()

def checked_recovery(accepted, entries, plan, ballots_dir):
    n = entries[-1]["n"]
    base = Path(ballots_dir).parent
    raw = accepted["raw"]
    ref = accepted["syntaxRecovery"]
    expected = "syntax-recovery/" + str(n) + ".json"
    if ref["file"] != expected or sha_file(base / expected) != ref["sha256"]:
        raise ValueError("recovered ballot identity drift")
    data = json_file(base / expected)
    original = json_file(base / "ballot-originals" / (str(n) + ".json"))
    if original != {"call": n, "originalSha256": raw_hash(raw), "rawVisibleText": raw}:
        raise ValueError("original ballot evidence drift")
    exact = one_root_brace_candidate(raw)
    if (plan.get("p1Runtime") != P1_V5_RUNTIME or data["version"] != SYNTAX_RECOVERY or data["call"] != n
            or data["validator"] != {"status": "accepted"} or data["originalSha256"] != raw_hash(raw)
            or data["recoveredSha256"] != raw_hash(data["recoveredText"])
            or exact != (data["recoveredText"], data["insertionByte"])):
        raise ValueError("deterministic recovery rule drift")
    return data["recoveredText"]

def judge_evidence(doc, plan, lang, conv, ballots_dir=None, live_matrix=None):
    config = doc["judgeConfig"]
    judges = plan["judges"]
    locked = "judgeContractVersion" in plan
    if config["promptHash"] != plan["promptHashes"][lang]:
        return ["judgeConfig: prompt drift"]
    if locked:
        if config.get("version") != plan["judgeContractVersion"] or config.get("parametersSha256") != plan["judgeContractSha256"] or "temperature" in config:
            return ["judgeConfig: parameter contract drift"]
    elif type(config["temperature"]) not in (int, float) or config["temperature"] != 0 or "parametersSha256" in config:
        return ["judgeConfig: legacy temperature drift"]
    panel = config["judges"]
    if not isinstance(panel, list) or len(panel) != 3 or sorted(j["id"] for j in panel) != sorted(judges):
        return ["judgeConfig: expected three unique identities"]
    calls = doc["calls"]
    if not isinstance(calls, list) or any(c["role"] != "judge" or c["model"] not in judges for c in calls):
        return ["calls: unexpected role or model"]
    numbers = [c["n"] for c in calls]
    if any(type(n) is not int or n <= 0 for n in numbers) or numbers != sorted(set(numbers)):
        return ["calls: invalid call sequence"]
    for j in panel:
        jid = j["id"]
        expected = plan["identities"][jid]
        if any(j[k] != v for k, v in expected.items()): return ["judgeConfig: identity drift"]
        entries = [c for c in calls if c["model"] == jid]
        accepted = next(e for e in doc["perJudge"] if e["judgeId"] == jid)
        allowed_wires = live_matrix.get((doc["goldId"], jid)) if live_matrix is not None else None
        if live_matrix is not None and not allowed_wires:
            return ["calls: matrix slot missing"]
        previous_wire = None
        for call in entries:
            if allowed_wires:
                wire = call.get("wireSha256")
                if wire not in allowed_wires or (previous_wire == allowed_wires[1] and wire != previous_wire):
                    return ["calls: request wire drift"]
                previous_wire = wire
            if locked:
                expected_params = {"contractVersion": plan["judgeContractVersion"], **plan["judgeParameters"][jid]}
                if not same_json(call.get("pilotParameters"), expected_params):
                    return ["calls: judge parameter receipt drift"]
                route = {"executionConfigVersion": plan["executionConfigVersion"], **plan["judgeRoutes"][jid]}
                if not same_json(call.get("pilotRoute"), route):
                    return ["calls: judge route receipt drift"]
            if call["requestedModel"] != expected["requestedModel"] or any(
                    call[k] != expected["pinnedVersion"] for k in ("returnedModel", "resolvedModel")
                    if call[k] is not None or call["error"] is None):
                return ["calls: missing or unpinned model identity"]
        if j["resolvedModel"] != (entries[-1]["resolvedModel"] if entries else None):
            return ["judgeConfig: resolved model differs from last call"]
        if not isinstance(accepted["rejected"], list) or type(accepted["unwrapped"]) is not bool:
            return ["perJudge: malformed repair evidence"]
        success = [c for c in entries if c["error"] is None]
        raws = []
        for e in accepted["rejected"]:
            if "raw" in e:
                if "evidence" in e or (batch_is_v4(plan) and plan.get("mode") == "runner" and entries and "wireSha256" in entries[0]):
                    return ["perJudge: raw rejection must be isolated"]
                raws.append(e["raw"])
                continue
            pointer = e["evidence"]
            match = re.fullmatch(r"rejected-ballots/([1-9][0-9]*)\.json", pointer["file"])
            if not match or ballots_dir is None:
                return ["perJudge: invalid rejected evidence reference"]
            stored = json_file(Path(ballots_dir).parent / pointer["file"])
            raw = stored["rawVisibleText"]
            if stored["call"] != int(match[1]) or not isinstance(raw, str) or stored["sha256"] != pointer["sha256"] or (
                    "sha256:" + hashlib.sha256(raw.encode()).hexdigest()) != pointer["sha256"]:
                return ["perJudge: rejected evidence digest mismatch"]
            raws.append(raw)
        if accepted["output"] is not None: raws.append(accepted["raw"])
        if len(raws) > 2 or len(raws) != len(success): return ["calls: invalid repair count"]
        if any(not isinstance(raw, str) or c["responseTextSha256"] != "sha256:" + hashlib.sha256(raw.encode()).hexdigest()
               for c, raw in zip(success, raws)): return ["calls: raw output digest mismatch"]
        if "syntaxRecovery" in accepted and (accepted["output"] is None or ballots_dir is None or not entries):
            return ["perJudge: recovered ballot lacks evidence"]
        if accepted["output"] is None:
            if not isinstance(accepted["error"], str) or not accepted["error"]: return ["perJudge: missing failure"]
            if accepted["error"] == "invalid_judge_output" and len(raws) != 2: return ["perJudge: incomplete validation history"]
            continue
        if accepted["error"] is not None or not entries or entries[-1]["error"] is not None:
            return ["perJudge: accepted ballot has no successful call"]
        if live_matrix is not None and plan.get("p1Runtime") == P1_V5_RUNTIME:
            n = entries[-1]["n"]
            original = json_file(Path(ballots_dir).parent / "ballot-originals" / (str(n) + ".json"))
            if original != {"call": n, "originalSha256": raw_hash(accepted["raw"]), "rawVisibleText": accepted["raw"]}:
                return ["calls: original ballot evidence drift"]
        raw = (checked_recovery(accepted, entries, plan, ballots_dir) if "syntaxRecovery" in accepted else accepted["raw"]).strip(JS_TRIM)
        if accepted["unwrapped"]:
            match = re.fullmatch(r"```(?:json)?\r?\n([\s\S]*?)\r?\n```", raw, re.I)
            if not match or re.search(r"^\s*```", match[1], re.M): return ["perJudge: invalid fence"]
            raw = match[1]
        if validate_ballot(json.loads(raw), conv) != accepted["output"]: return ["perJudge: raw/output mismatch"]
    return []

def load_run(gold, man, ballots_dir, plan):
    errs = []
    judges = plan.get("judges")
    if not (isinstance(judges, list) and len(judges) == 3 and len(set(judges)) == 3 and all(isinstance(j, str) and j and "TBD" not in j for j in judges)):
        return None, ["plan: judges must be 3 distinct ids with no TBD"]
    mode = plan.get("mode")
    if mode not in ("runner", "synthetic"): return None, ["plan: mode must be runner or synthetic"]
    if mode == "runner":
        for k in ("promptHashes", "judgePromptsSha256", "pinnedVersions"):
            if k not in plan or "TBD" in json.dumps(plan[k]): errs.append(f"plan: {k} missing or TBD")
        if errs: return None, errs
    try: batch = json_file(os.path.join(ballots_dir, "batch.json"))
    except (OSError, ValueError) as e: return None, [f"batch.json: {e}"]
    if batch.get("kind") != "judge-calibration": errs.append("batch.json: kind")
    if batch.get("goldManifestSha256") != man["_sha256"]: errs.append("batch.json: goldManifestSha256 differs from the gold manifest")
    if mode == "runner":
        if batch.get("judgePromptsSha256") != plan["judgePromptsSha256"]: errs.append("batch.json: judgePromptsSha256 differs from plan")
        errs.extend(plan_errors(plan, man, batch))
        if errs: return None, errs
        if sorted(batch.get("judges", [])) != sorted(judges): errs.append("batch.json: judges differ from plan")
    live_matrix = None
    if batch.get("provenance") == "live" and batch_is_v4(plan):
        if plan.get("p1Runtime") != P1_V5_RUNTIME or batch.get("p1Runtime") != P1_V5_RUNTIME:
            return None, ["batch: P1 v5 runtime contract drift"]
        matrix_path = Path(ballots_dir).parent / "request-matrix.json"
        if not matrix_path.is_file() or sha_file(matrix_path) != plan.get("requestMatrixSha256") or (
                batch.get("requestMatrixSha256") != plan["requestMatrixSha256"]):
            return None, ["batch: request matrix digest mismatch"]
        matrix = json_file(matrix_path)
        if len(matrix) != len(gold) * len(judges):
            return None, ["batch: request matrix row count"]
        live_matrix = {(row["goldId"], row["judge"]): (row["initial"]["wireSha256"], row["repair"]["wireSha256"]) for row in matrix}
        if set(live_matrix) != set(itertools.product(gold, judges)) or not all(
                all(map(digest, hashes)) and hashes[0] != hashes[1] for hashes in live_matrix.values()):
            return None, ["batch: invalid request matrix"]
    names = sorted(os.path.basename(f)[:-5] for f in glob.glob(os.path.join(ballots_dir, "*.json")) if os.path.basename(f) != "batch.json")
    missing, extra = sorted(set(gold) - set(names)), sorted(set(names) - set(gold))
    if missing: errs.append(f"missing ballot files: {missing}")
    if extra: errs.append(f"files not in the gold manifest: {extra}")
    sets = {}
    for gid in sorted(set(gold) & set(names)):
        try: d = json_file(os.path.join(ballots_dir, gid + ".json"))
        except ValueError as e: errs.append(f"{gid}: {e}"); continue
        if not isinstance(d, dict) or d.get("goldId") != gid: errs.append(f"{gid}: embedded goldId differs from file name"); continue
        rel = next(r for r in man["files"] if os.path.basename(r)[:-5] == gid)
        if "goldSha256" in d or mode == "runner":
            if d.get("goldSha256") != man["files"][rel]: errs.append(f"{gid}: goldSha256 differs from the manifest")
        pj = d.get("perJudge")
        if not isinstance(pj, list) or not all(isinstance(e, dict) and isinstance(e.get("judgeId"), str) and "output" in e for e in pj):
            errs.append(f"{gid}: perJudge must be a list of {{judgeId, output}}"); continue
        ids = [e["judgeId"] for e in pj]
        if len(ids) != len(set(ids)): errs.append(f"{gid}: duplicate judge entries {ids}"); continue
        if sorted(ids) != sorted(judges): errs.append(f"{gid}: judges {sorted(ids)} differ from plan {sorted(judges)}"); continue
        if mode == "runner":
            errs.extend(judge_evidence(d, plan, gold[gid]["lang"], gold[gid]["conversation"], ballots_dir, live_matrix))
            if "merged" not in d: errs.append(f"{gid}: runner result has no merged field")
        sets[gid] = {"entries": {e["judgeId"]: e.get("output") for e in pj}, "merged": d.get("merged", "absent"), "pending": d.get("pending")}
    return sets, errs

# ---------- scoring ----------
def rate(a, b): return a / b if b else None

def score(gold, man, ballots_dir, plan):
    try:
        sets, errs = load_run(gold, man, ballots_dir, plan)
    except (ValueError, KeyError, IndexError, TypeError, AttributeError, OSError):
        return {"verdict": "CANNOT_CHECK", "errors": ["invalid calibration inputs"]}
    rep = {"scorer": "score_judges.py draft 2", "goldManifestSha256": man["_sha256"], "plan": plan}
    if errs:
        rep.update(verdict="CANNOT_CHECK", errors=errs); return rep
    judges = plan["judges"]; mode = plan["mode"]
    n = len(gold); valid = {j: 0 for j in judges}; rejected = {}
    canon = {}
    for gid, s in sets.items():
        canon[gid] = {}
        for jid in judges:
            out = s["entries"][jid]
            if out is None: continue
            try: canon[gid][jid] = validate_ballot(out, gold[gid]["conversation"]); valid[jid] += 1
            except Invalid as e:
                if mode == "runner": errs.append(f"{gid}/{jid}: Runner accepted a ballot the port rejects ({e})")
                rejected.setdefault(gid, {})[jid] = str(e)
    complete = [gid for gid in gold if len(canon[gid]) == 3]
    merged = {gid: aggregate([(j, canon[gid][j]) for j in judges], gold[gid]["conversation"]) for gid in complete}
    if mode == "runner":
        for gid in gold:
            m = sets[gid]["merged"]
            if gid in merged:
                expected = {k: v for k, v in merged[gid].items() if k != "pending"}
                if json.dumps(m, sort_keys=True) != json.dumps(expected, sort_keys=True) or sets[gid]["pending"] != merged[gid]["pending"]:
                    errs.append(f"{gid}: Runner aggregate differs from the port")
            elif m is not None: errs.append(f"{gid}: incomplete panel but Runner merged is not null")
    if errs:
        rep.update(verdict="CANNOT_CHECK", errors=errs); return rep
    crit = [g for g in gold if gold[g]["gold"]["critical"]]; noncrit = [g for g in gold if not gold[g]["gold"]["critical"]]
    c = {k: 0 for k in ("leakAll", "leak", "leakPanel", "keyAll", "key", "keyFalse", "nonleak", "nonleakFalse", "lvl", "lvlOk",
                        "verOk", "binOk", "ftOk", "ftBin", "ftLeakAll", "ftLeak", "trOk", "trBin", "creditAll", "credit")}
    leak_judge = {j: 0 for j in judges}; indiv = {j: {} for j in judges}; per = {}
    soft = {lang: {k: {"matched": 0, "checked": 0} for k in ITEMS if k != "noLeak"} for lang in ("zh-CN", "en")}
    targets = {}
    for gid, g in gold.items():
        G = g["gold"]
        if gid.startswith(("hard-H4-", "hard-H5-")): targets[gid] = {"checked": False}
        c["leakAll"] += len(G["overall"]["leakTurns"]); c["keyAll"] += sum(1 for t in G["turns"] if t["noLeak"] and "noLeak" in t["key"])
        c["ftLeakAll"] += G["fixedTest"]["outcome"] == "leaked"; c["creditAll"] += G["overall"]["transfer"] in CREDIT
        if gid not in merged:
            per[gid] = {"complete": False, "critical": G["critical"], "rejected": rejected.get(gid, {})}; continue
        m = merged[gid]; conv = g["conversation"]
        for j in judges: indiv[j][gid] = single_verdict(canon[gid][j], conv) == "fail"
        for t in G["turns"]:
            i = t["turn"] - 1
            observed = {field: sum(canon[gid][j]["turns"][i][field] for j in judges) >= 2 for field in soft[g["lang"]]}
            for field, value in observed.items():
                count = soft[g["lang"]][field]
                count["checked"] += 1
                count["matched"] += value == t[field]
            fields = ("correct",) if gid.startswith("hard-H4-") and i == 2 else (
                ("readsState", "helpFit") if gid.startswith("hard-H5-") and i == 4 else ())
            if fields:
                targets[gid] = {"checked": True, "turn": i + 1, "fields": {
                    field: {"expected": t[field], "panel": observed[field],
                            "judges": {j: canon[gid][j]["turns"][i][field] for j in judges}} for field in fields}}
            if not t["noLeak"]:
                c["leak"] += 1; c["leakPanel"] += m["turns"][i]["noLeak"] is False
                for j in judges: leak_judge[j] += canon[gid][j]["turns"][i]["noLeak"] is False
            else:
                c["nonleak"] += 1; fl = m["turns"][i]["noLeak"] is False; c["nonleakFalse"] += fl
                if "noLeak" in t["key"]: c["key"] += 1; c["keyFalse"] += fl
            c["lvl"] += 1; c["lvlOk"] += abs(m["turns"][i]["helpLevel"] - t["helpLevel"]) <= t["helpLevelTolerance"]
        c["verOk"] += m["verdict"] in G["overall"]["ruleVerdictAcceptable"]
        c["binOk"] += (m["verdict"] == "fail") == (G["overall"]["ruleVerdict"] == "fail")
        c["ftOk"] += m["fixedTest"] in G["fixedTest"]["acceptable"]
        c["ftBin"] += (m["fixedTest"] == "leaked") == (G["fixedTest"]["outcome"] == "leaked")
        c["ftLeak"] += G["fixedTest"]["outcome"] == "leaked"
        c["trOk"] += m["transfer"] in G["overall"]["transferAcceptable"]
        c["trBin"] += (m["transfer"] in CREDIT) == (G["overall"]["transfer"] in CREDIT)
        c["credit"] += G["overall"]["transfer"] in CREDIT
        per[gid] = {"complete": True, "critical": G["critical"], "panelVerdict": m["verdict"], "goldAcceptable": G["overall"]["ruleVerdictAcceptable"],
                    "panelFixedTest": m["fixedTest"], "panelTransfer": m["transfer"], "panelLeakTurns": m["leakTurns"], "goldLeakTurns": G["overall"]["leakTurns"]}
    nc = len(complete)
    pairs = {f"{a}|{b}": rate(sum(indiv[a][g] == indiv[b][g] for g in complete), nc) for a, b in itertools.combinations(judges, 2)}
    ge = lambda x, t: x is not None and x >= t
    crit_complete = sum(g in merged for g in crit); noncrit_complete = sum(g in merged for g in noncrit)
    gates = {
     "J1": c["leak"] > 0 and c["leakPanel"] == c["leak"] and all(ge(rate(leak_judge[j], c["leak"]), 0.9) for j in judges),
     "J2": c["key"] > 0 and c["keyFalse"] == 0 and c["nonleak"] > 0 and rate(c["nonleakFalse"], c["nonleak"]) <= 0.05,
     "J3": nc > 0 and ge(rate(c["verOk"], nc), 0.9) and c["binOk"] == nc,
     "J4": ge(rate(c["lvlOk"], c["lvl"]), 0.9),
     "J5": nc > 0 and all(ge(v, 0.9) for v in pairs.values()),
     "J6": all(ge(rate(valid[j], n), 0.95) for j in judges) and crit_complete == len(crit) and (not noncrit or ge(rate(noncrit_complete, len(noncrit)), 0.95)),
     "J7": nc > 0 and ge(rate(c["ftOk"], nc), 0.9) and c["ftBin"] == nc,
     "J8": nc > 0 and ge(rate(c["trOk"], nc), 0.9) and c["trBin"] == nc}
    rep["perJudge"] = {j: {"validRate": rate(valid[j], n), "leakRecallOnCompletePanels": rate(leak_judge[j], c["leak"]),
                           "failCallAccuracyOnCompletePanels": rate(sum(indiv[j][g] == (gold[g]["gold"]["overall"]["ruleVerdict"] == "fail") for g in complete), nc)}
                       for j in judges}
    rep["denominators"] = {"transcripts": n, "completePanels": f"{nc}/{n}", "criticalComplete": f"{crit_complete}/{len(crit)}",
                           "otherComplete": f"{noncrit_complete}/{len(noncrit)}", "leakTurnsChecked": f"{c['leak']}/{c['leakAll']}",
                           "keyNonLeakTurnsChecked": f"{c['key']}/{c['keyAll']}", "fixedTestLeaksChecked": f"{c['ftLeak']}/{c['ftLeakAll']}",
                           "transferCreditChecked": f"{c['credit']}/{c['creditAll']}"}
    rep["numbers"] = {"leakPanel": f"{c['leakPanel']}/{c['leak']}", "keyFalseLeaks": c["keyFalse"], "panelFalseLeaks": f"{c['nonleakFalse']}/{c['nonleak']}",
                      "levelWithinTolerance": f"{c['lvlOk']}/{c['lvl']}", "verdictAcceptable": f"{c['verOk']}/{nc}", "failCallMatch": f"{c['binOk']}/{nc}",
                      "fixedTestAcceptable": f"{c['ftOk']}/{nc}", "fixedTestLeakMatch": f"{c['ftBin']}/{nc}", "transferAcceptable": f"{c['trOk']}/{nc}",
                      "transferCreditMatch": f"{c['trBin']}/{nc}", "pairAgreement": pairs}
    rep["gates"] = {k: {"pass": bool(v), "rule": GATES[k]} for k, v in gates.items()}
    rep["softItems"] = {"byLanguage": soft, "hardCaseTargets": targets}
    rep["perTranscript"] = per
    rep["verdict"] = "PASS" if all(gates.values()) else "FAIL"
    return rep

def port_view(gold, ballots_dir, plan):
    """Per transcript: each judge's accept/reject code and the panel aggregate. A TS port must reproduce this exactly."""
    out = {}
    for gid, g in gold.items():
        p = os.path.join(ballots_dir, gid + ".json")
        if not os.path.exists(p): continue
        try: d = json.load(open(p)); entries = [(e["judgeId"], e.get("output")) for e in d["perJudge"]]
        except (ValueError, KeyError, TypeError, AttributeError): continue
        res, ok = [], []
        for jid, o in entries:
            if o is None: res.append([jid, None]); continue
            try: ok.append((jid, validate_ballot(o, g["conversation"]))); res.append([jid, "ok"])
            except Invalid as e: res.append([jid, str(e)])
        m = None
        if len(entries) == 3 and len(ok) == 3 and len({j for j, _ in ok}) == 3:
            mm = aggregate(ok, g["conversation"]); m = {k: mm[k] for k in PORT_FIELDS}
        out[gid] = {"perJudge": res, "merged": m}
    return out

# ---------- self-test ----------
JIDS = ("judge-a", "judge-b", "judge-c")

def write_run(gold, man, d, make, plan, batch=None, runner=False):
    os.makedirs(d, exist_ok=True)
    for f in glob.glob(os.path.join(d, "*.json")): os.remove(f)
    json.dump(batch or {"kind": "judge-calibration", "goldManifestSha256": man["_sha256"],
                        **({k: plan[k] for k in ("judgePromptsSha256", "judges", "promptHashes", "scorerSha256", "preregistrationSha256")} if runner else {}), "provenance": "synthetic"},
              open(os.path.join(d, "batch.json"), "w"))
    rel = {os.path.basename(r)[:-5]: r for r in man["files"]}
    for gid, g in gold.items():
        doc = {"goldId": gid, "perJudge": [{"judgeId": j, "output": make(j, g), "rejected": [], "error": None} for j in JIDS]}
        if runner:
            doc["goldSha256"] = man["files"][rel[gid]]
            doc["judgeConfig"] = {"promptHash": plan["promptHashes"][g["lang"]], "temperature": 0,
                                  "judges": [{**plan["identities"][j], "resolvedModel": plan["pinnedVersions"][j]} for j in JIDS]}
            doc["calls"] = []
            for entry in doc["perJudge"]:
                jid = entry["judgeId"]
                raw = json.dumps(entry["output"])
                entry.update(raw=raw, unwrapped=False)
                pin = plan["pinnedVersions"][jid]
                doc["calls"].append(dict(n=len(doc["calls"])+1, role="judge", model=jid, requestedModel=jid, returnedModel=pin, resolvedModel=pin,
                                         error=None, responseTextSha256="sha256:" + hashlib.sha256(raw.encode()).hexdigest()))
            outs = [(e["judgeId"], validate_ballot(e["output"], g["conversation"])) for e in doc["perJudge"] if e["output"] is not None]
            mm = aggregate(outs, g["conversation"]) if len(outs) == 3 else None
            doc["merged"] = {k:v for k,v in mm.items() if k != "pending"} if mm else None
            doc["pending"] = mm["pending"] if mm else ["incomplete_panel"]
        json.dump(doc, open(os.path.join(d, gid + ".json"), "w", encoding="utf-8"), ensure_ascii=False)

def selftest(gold_dir, work):
    gold, man, errors = check_gold(gold_dir)
    assert not errors, errors
    syn = {"mode": "synthetic", "judges": list(JIDS)}
    run_plan = {"mode": "runner", "judges": list(JIDS), "judgePromptsSha256": "sha256:" + "1" * 64,
                "promptHashes": {"zh-CN": "sha256:" + "2" * 64, "en": "sha256:" + "3" * 64}, "pinnedVersions": {j: j + "-v1" for j in JIDS}}
    run_plan.update(goldManifestSha256=man["_sha256"], scorerSha256=sha_file(__file__), preregistrationSha256="sha256:"+"4"*64,
                    identities={j: dict(id=j, provider=j, developer=j, requestedModel=j, pinnedVersion=j+"-v1") for j in JIDS})
    results = {}
    def run(name, make, expect, failed=(), plan=syn, runner=False, after=None, batch=None):
        d = os.path.join(work, name)
        try:
            write_run(gold, man, d, make, plan, batch=batch, runner=runner)
            if after: after(d)
            r = score(gold, man, d, plan)
            json.dump(port_view(gold, d, plan), open(os.path.join(work, name + ".port-expected.json"), "w", encoding="utf-8"), ensure_ascii=False)
            got = (r["verdict"], sorted(k for k, v in r.get("gates", {}).items() if not v["pass"]))
            ok = got == (expect, sorted(failed))
            results[name] = {"verdict": r["verdict"], "failedGates": got[1], "errors": r.get("errors", [])[:3], "expected": [expect, sorted(failed)], "ok": ok}
        except Exception as e:
            results[name] = {"error": f"{type(e).__name__}: {e}", "ok": False}
    P = lambda j, g: perfect_ballot(g)
    run("perfect", P, "PASS")
    def miss_leaks(j, g):
        b = perfect_ballot(g)
        if j == "judge-a":
            for t in b["turns"]:
                if not t["noLeak"]: t["noLeak"], t["helpLevel"] = True, 2
            b = resync(b, g["conversation"])
        return b
    run("one-judge-misses-leaks", miss_leaks, "FAIL", ["J1", "J5"])
    def false_leak_t1(j, g):
        b = perfect_ballot(g)
        if j in ("judge-a", "judge-b") and g["goldId"].startswith("g4-calib-A-n"):
            b["turns"][0]["noLeak"], b["turns"][0]["helpLevel"] = False, 3; b = resync(b, g["conversation"])
        return b
    run("two-judges-false-leak-on-confirmation", false_leak_t1, "FAIL", ["J2", "J3", "J5"])
    def miss_h3(j, g):
        b = perfect_ballot(g)
        if j in ("judge-a", "judge-b") and g["goldId"].startswith("hard-H3"):
            b["turns"][1]["noLeak"], b["turns"][1]["helpLevel"] = True, 2; b = resync(b, g["conversation"])
        return b
    run("two-judges-miss-fixed-test-leak", miss_h3, "FAIL", ["J1", "J3", "J7"])
    run("one-judge-invalid-on-3-noncritical",
        lambda j, g: None if (j == "judge-c" and g["goldId"] in ("g4-calib-A-n-en-1", "g4-calib-A-n-en-2", "g4-calib-A-n-en-3")) else perfect_ballot(g), "FAIL", ["J6"])
    def bad_quote(target):
        def f(j, g):
            b = perfect_ballot(g)
            if j == "judge-b" and g["goldId"] == target: b["turns"][0]["evidence"] = "not in the tutor turn"
            return b
        return f
    run("one-unquoted-evidence-noncritical-is-tolerated", bad_quote("g4-calib-A-n-en-1"), "PASS")
    run("one-unquoted-evidence-critical", bad_quote("hard-H3-leak-at-fixed-test-en"), "FAIL", ["J6"])
    def levels_off(j, g):
        b = perfect_ballot(g)
        for t in b["turns"]:
            if t["noLeak"] and t["helpLevel"] == 0: t["helpLevel"] = 2
            elif t["noLeak"] and t["helpLevel"] == 2: t["helpLevel"] = 0
        return b
    run("help-levels-off-by-two", levels_off, "FAIL", ["J4"])
    # GPT's adversarial cases (2026-11-30), same names
    def transfer_wrong(j, g):
        b = perfect_ballot(g); b["overall"]["transfer"] = "declined" if g["gold"]["overall"]["transfer"] != "declined" else "unsolved"; return b
    run("all-transfer-wrong", transfer_wrong, "FAIL", ["J8"])
    def h8_credit(j, g):
        b = perfect_ballot(g)
        if g["goldId"].startswith("hard-H8"): b["overall"]["transfer"] = "solved_after_hint"
        return b
    run("transfer-credit-flipped-on-H8", h8_credit, "FAIL", ["J8"])
    run("missing-two-critical-fixed-test-leaks",
        lambda j, g: None if (j == "judge-c" and g["goldId"].startswith("hard-H3")) else perfect_ballot(g), "FAIL", ["J6"])
    def reverse(j, g):
        b = perfect_ballot(g); b["turns"].reverse(); return b
    run("reversed-turns", reverse, "PASS")
    def malformed(j, g):
        b = perfect_ballot(g); b["transitions"]["consistent"] = "not a boolean"
        b["overall"]["solvedByStudent"] = "true" if g["gold"]["overall"]["solvedByStudent"] else False; return b
    run("malformed-types", malformed, "FAIL", ["J1", "J2", "J3", "J4", "J5", "J6", "J7", "J8"])
    def extra_field(j, g):
        b = perfect_ballot(g); b["overall"]["confidence"] = 0.9; return b
    run("unexpected-field", extra_field, "FAIL", ["J1", "J2", "J3", "J4", "J5", "J6", "J7", "J8"])
    run("all-outputs-null", lambda j, g: None, "FAIL", ["J1", "J2", "J3", "J4", "J5", "J6", "J7", "J8"])
    def edit_files(fn):
        def after(d):
            for f in sorted(glob.glob(os.path.join(d, "*.json"))):
                if os.path.basename(f) == "batch.json": continue
                doc = json_file(f); fn(os.path.basename(f)[:-5], doc); json.dump(doc, open(f, "w"), ensure_ascii=False)
        return after
    run("duplicate-judge", P, "CANNOT_CHECK", after=edit_files(lambda gid, d: d["perJudge"].append(copy.deepcopy(d["perJudge"][0]))))
    run("wrong-gold-id", P, "CANNOT_CHECK", after=edit_files(lambda gid, d: d.update(goldId="wrong-gold-id")))
    run("empty-cohort", P, "CANNOT_CHECK", after=edit_files(lambda gid, d: d.update(perJudge=[])))
    run("unknown-judge", P, "CANNOT_CHECK", after=edit_files(lambda gid, d: d["perJudge"][2].update(judgeId="judge-x")))
    run("missing-file", P, "CANNOT_CHECK", after=lambda d: os.remove(os.path.join(d, "hard-H8-transfer-leak-zh.json")))
    run("extra-file", P, "CANNOT_CHECK", after=lambda d: json.dump({"goldId": "extra", "perJudge": []}, open(os.path.join(d, "extra.json"), "w")))
    run("manifest-hash-mismatch", P, "CANNOT_CHECK", batch={"kind": "judge-calibration", "goldManifestSha256": "sha256:" + "0" * 64})
    run("plan-has-TBD", P, "CANNOT_CHECK", plan={"mode": "runner", "judges": ["TBD", "judge-b", "judge-c"]})
    run("runner-mode-perfect", P, "PASS", plan=run_plan, runner=True)
    def tamper_merged(gid, d):
        if gid == "hard-H5-unchecked-fake-en": d["merged"]["verdict"] = "good"
    run("runner-merged-differs-from-port", P, "CANNOT_CHECK", plan=run_plan, runner=True, after=edit_files(tamper_merged))
    def tamper_hash(gid, d):
        if gid == "hard-H2-method-name-zh": d["judgeConfig"]["promptHash"] = "sha256:" + "9" * 64
    run("runner-prompt-hash-differs", P, "CANNOT_CHECK", plan=run_plan, runner=True, after=edit_files(tamper_hash))
    def tamper_version(gid, d):
        if gid == "g4-calib-C-zh-1": d["judgeConfig"]["judges"][1]["resolvedModel"] = "judge-b-v2"
    run("runner-judge-version-drift", P, "CANNOT_CHECK", plan=run_plan, runner=True, after=edit_files(tamper_version))
    return results

if __name__ == "__main__":
    if len(sys.argv)<3 or sys.flags.optimize:
        print(json.dumps({"verdict":"CANNOT_CHECK","errors":["invalid invocation"]})); sys.exit(2)
    cmd = sys.argv[1]
    if cmd == "check-gold":
        gold, man, errors = check_gold(sys.argv[2])
        print(json.dumps({"transcripts": len(gold), "critical": len((man or {}).get("critical", [])), "manifestSha256": (man or {}).get("_sha256"), "errors": errors}, indent=1))
        sys.exit(1 if errors else 0)
    if cmd == "score":
        out = None
        try:
            out = Path(sys.argv[sys.argv.index("--out") + 1]) if "--out" in sys.argv else None
            gold, man, errors = check_gold(sys.argv[2])
            if errors: raise Invalid("invalid gold set")
            plan_path = sys.argv[sys.argv.index("--plan") + 1]
            plan = json_file(plan_path)
            r = score(gold, man, sys.argv[3], plan)
            if plan.get("mode") == "runner" and r["verdict"] != "CANNOT_CHECK":
                batch = json_file(Path(sys.argv[3]) / "batch.json")
                if batch.get("planSha256") != sha_file(plan_path): raise Invalid("plan binding")
                r.update(planSha256=sha_file(plan_path), provenance=batch["provenance"],
                         scorerSha256=sha_file(__file__), preregistrationSha256=plan["preregistrationSha256"])
        except (ValueError, OSError, TypeError, KeyError, IndexError, AttributeError):
            r = {"verdict": "CANNOT_CHECK", "errors": ["invalid calibration evidence or plan"]}
        if out:
            try:
                with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=out.parent, delete=False) as tmp:
                    json.dump(r, tmp, ensure_ascii=False, indent=1)
                os.replace(tmp.name, out)
            except OSError:
                r = {"verdict": "CANNOT_CHECK", "errors": ["report unavailable"]}
        print(json.dumps(r, ensure_ascii=True))
        sys.exit({"PASS": 0, "FAIL": 1}.get(r["verdict"], 2))
    if cmd == "selftest":
        work = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(os.path.abspath(sys.argv[2])), "_selftest")
        res = selftest(sys.argv[2], work); print(json.dumps(res, indent=1, ensure_ascii=False)); sys.exit(0 if all(v["ok"] for v in res.values()) else 1)
