# Bounded transport recovery for evaluation runs

`evaluation-transport-v1` is an opt-in policy for a journal-backed evaluation Session. The PQ-01 bridge `pq01-p1-v5-ft1` applies it prospectively, after the 34 calls in the stopped v5-R1 run. The original v5 and R1 decisions remain `CANNOT_CHECK`.

## Reused components

| Existing component | Role in this extension |
| --- | --- |
| Session and the provider HTTP worker (#441) | Existing request serialization, HTTP deadlines, redacted transport stages and attempt settlement. The new policy uses the same dispatch path and receives classified failures. |
| P1Ledger, frozen matrix and grant (#441, #447) | Existing ordering, persisted reservation before dispatch, append-only settlement, in-flight guard, exact-plan replay and one-shot authorization. The extension checks recovery parent, request digest, wire digest, reserve and delay. |
| Deterministic JSON recovery and content repair (#445) | Existing complete Validator, original one-character rule, rejection evidence and at most one model content repair. Content repair has a separate frozen wire and a separate transport limit. |
| R1 and independent scorer (#447) | Inherit and recheck the 32-call prefix and the #32 to #33 recovery. The new scorer verifies the extension envelope, then calls the original J1–J8 scorer. The partial audit also works on the original stopped R1. |
| Local launcher, Doctor and progress monitor | Keep the existing Windows PowerShell 5.1 secret isolation and structured output. Use the audit JSON or the existing SQLite monitor for local operations. TutorBench Observatory's corpus dashboard does not currently consume this P1 SQLite schema. |

## Transport contract

| Evidence | Disposition |
| --- | --- |
| Allowlisted temporary DNS, connection, TLS or socket failure | At most one recovery on that wire. TLS certificate, protocol and unclassified worker errors stop globally. |
| HTTP 408, 429, 502, 503, 504 or 520 | At most one recovery on that wire. Delay is the greater of two seconds and a valid Retry-After. A Retry-After above 60 seconds closes the wire for this batch. |
| Known header or body timeout, including a deadline abort in a known network phase | At most one recovery with a second reservation. An indeterminate worker deadline or an oversize body stops globally. |
| HTTP 500 | Close the position after settlement. A nonspecific 500 alone does not authorize a repeat. |
| Invalid ballot JSON, fields, quotes or enumerations | Existing ballot parser, deterministic recovery and content repair apply. A filtered, truncated or empty response follows its existing position closure. None opens the transport circuit. |
| Model identity, authorization, budget, unknown cost or evidence error | Global stop. No fallback or model substitution. |

The two-attempt limit includes the first attempt. Each recovery is queued immediately after the settled parent. Two consecutive closed or exhausted transport wires for the same logical Provider open its circuit. A confirmed model response resets the counter before the circuit opens. An open circuit skips subsequent positions for that Provider for the rest of this batch. Reopening requires a future approved run contract. There is no timed half-open paid probe. Replaying the settled journal reconstructs circuit decisions. A recoverable error at a position never creates a second content repair opportunity. When a position closes, J6 is checked before any other eligible position is dispatched.

The local ledger prevents redispatch of completed positions. A timed-out POST may still have reached the server. Each new attempt has a separate reservation, and an unknown previous charge remains held. Only a verified pre-dispatch DNS failure or refused connection can release its own reservation. An unsettled row or an in-flight marker blocks replay and must be accounted for before authorizing any future continuation. The implementation makes no server-side exactly-once assumption. [RFC 9110 retry semantics](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2) · [Retry-After](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.3) · [Mistral error glossary](https://docs.mistral.ai/resources/error-glossary) · [Cloudflare HTTP 520](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-520/)

## PQ-01 formal eligibility and offline audit

`prepare-p1-ft.mjs` creates an unsigned, private continuation from the reviewed ledger digest and original stopped R1 status. It binds the original plan, matrix, model and Judge fingerprints, history and the new runtime and independent scorer. The first eligible new dispatch, #35, recovers only #34 with the exact same request and a separate reservation. The archived run stays in place. The new extension is an explicit amendment made after the TLS failure.

A future live invocation requires a fresh local one-shot grant under the existing launcher, bound to the exact runtime, configuration, plan, matrix, FT contract, original ledger and same USD 22 cap. It validates that grant at launch and claims the exact original ledger once on the workstation. Start-up ticket expiry does not classify any in-batch response. The core entry is `judge-calibrate --p1-ft --live --resume`, with the existing private input and authorization arguments. The original R1 permit and launcher task are bound to R1 and cannot be reused. The FT1 historical bridge is pinned to exactly the reviewed 34-call prefix. A new grant and snapshot alone cannot restart FT1 after a later stop. A future generic continuation must accept a freshly authorized snapshot and the disposition of any unsettled row while preserving the approved policy, cumulative budget and completed positions.

Use `score_judges_ft.py audit <gold-dir> <run/raw> --plan <run/plan.json>` for read-only evidence inspection. It distinguishes `BATCH_INCOMPLETE`, `EVIDENCE_INTEGRITY_FAILED`, `AUTHORIZATION_OR_CONTRACT_FAILED`, `METRICS_FAILED` and `METRICS_PASSED`. It reports attempts, observed positions, valid votes and observed denominators. The original J1–J8 thresholds apply only when `score` verifies a full evidence envelope. The separate custody verifier also checks the local exclusive grant receipt, the raw evidence signature, an independent rescore and live provenance. An audit, an incomplete batch or synthetic results cannot establish P2 eligibility.

Future paid activation still requires final build and exact launcher binding, the existing VaultPresence and VerifyOnly gates and fresh user authorization. This offline change issues none of those grants.

## Network and operating limits

The P1 HTTP worker uses native HTTPS with `agent: false`. The child environment omits proxy environment variables and `NODE_OPTIONS`. Fetch follows its own dispatcher and can opt into environment proxies on Node 24. WinINET and WinHTTP settings are separate; system traffic interception or a tunnel can still affect the route. The historical `tls_handshake / ECONNRESET` establishes the stage and error, without establishing who reset the connection. `Inspect-EvaluationNetwork.ps1` reports configuration presence and coarse WinHTTP classification, with no network activity or proxy settings modifications. An unclassified localized result is reported as such. A provisioning check of configuration does not verify a live route. [Node.js HTTP proxy support](https://nodejs.org/download/release/latest-v24.x/docs/api/http.html#built-in-proxy-support) · [Microsoft WinHTTP](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netsh-winhttp) · [WinINET and WinHTTP configuration](https://learn.microsoft.com/en-us/windows/win32/winhttp/setting-wininet-proxy-configurations-in-winhttp)

The regular stress scenario can fit under USD 22 while the arithmetic sum of every optional wire and every transport recovery can exceed the cap. Exact reservations enforce the cap; the run can stop before the matrix is complete. Per-seat and panel fault limits can also end the run early. The unchanged reference assets are model-assisted and have no independent human expert validation.
