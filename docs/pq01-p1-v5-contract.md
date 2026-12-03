# PQ-01 P1 v5 experimental execution contract

The v4 batch is closed at CANNOT_CHECK. Its stop log and original ballots remain historical evidence. The v4 closure was an experimental design decision. J6 was still mathematically reachable at that point. v5 uses a fresh task identity, matrix binding, ledger and cumulative USD 22 cap. Live execution requires an independent one-shot grant.

## Deterministic Syntax Recovery v1

The formal P1 Runner records the original visible text and its digest before parsing a finished Judge response. The same original `parseBallot()` runs first for all three seats. Only a syntax error can enter `pq01-deterministic-root-brace-v1`. Recovery inserts exactly one closing brace at the end of the JSON payload when only its root object remains open. The existing single outer fence, if present, and surrounding whitespace are preserved. Unclosed strings, nested containers, missing values, malformed JSON and invalid Validator outcomes remain failures.

The candidate is accepted only after the unchanged complete Validator passes. Original and candidate digests, insertion offset, rule version, and Validator outcome are retained as private evidence. Failed candidates keep the existing model content repair path. Local syntax recovery performs no API request and does not consume a model content repair. The independent scorer reconstructs the permitted insertion, verifies the linked evidence and reapplies its pinned ballot checks.

A v5 J6-valid slot may contain a native valid ballot or a deterministically recovered ballot which satisfies the full Validator. Recovered votes remain distinguishable by origin. Report them separately from native first-round validity and model content repair outcomes. Each slot still contributes at most one valid vote. The per-seat and panel thresholds, reference labels, Rubric, Judge wire parameters and matrix remain fixed. Historical votes keep their original acceptance status.

## Transport and accounting

The Mistral formal P1 HTTP deadline is 1,200 seconds and the worker deadline is 1,230 seconds. Qwen and MiniMax retain 600 and 630 seconds. The connection deadline and existing system and provider behavior remain as previously configured. The Python collector waits without an overall subprocess timeout. Both Windows PowerShell launch layers wait for their children to finish. Authorization expiry governs entry, before execution, and does not interrupt an active batch.

The v5 report includes native first-round validity, deterministic recovery success over candidates, model content repair success over slots that used it, final validity, matrix coverage for attempts, and per-seat transport and latency observations. Formal gate results continue to come from the pinned J1–J8 scorer. Requests and token bounds are regenerated offline before authorization. The longer deadline changes exposure to waiting time, while still reserving the same maximum amount per attempt. v4 retains its own charges and v5 has its own cumulative cap.
