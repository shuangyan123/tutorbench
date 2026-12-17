// MOCK prototype launcher (OBS-002 B5-B): the Observatory with the real local helper and Core, plus the MOCK spec check
// and compile of mock-core.mjs in front of it, until Codex's spec contract exists. Every spec answer is stamped mock and
// the page says so on every surface; a plan made from a mock compile is shown but can never be confirmed or started.
//
//   node tools/premium-dashboard/spec-mock/serve.mjs        (from the repo root, after npm run build)
//
// How: the helper (workbench-server.mjs, unchanged) listens on its own port; this file listens on another and answers
// POST /api/spec/check and POST /api/spec/compile itself (same token, host and origin rules as the helper), passing
// every other request through to the helper as it came. Nothing here is served to the website.
/* global URL, fetch */
import { createServer, request } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createWorkbench } from "../workbench-server.mjs";
import { createSpecMock } from "./mock-core.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const MAX_BODY = 1024 * 1024;

function forward(target, req, body, headers) {
  return new Promise((done, fail) => {
    const u = new URL(target);
    const r = request({ host: u.hostname, port: u.port, method: req.method, path: req.url, headers }, done);
    r.on("error", fail);
    r.end(body);
  });
}

/** Starts the helper and the mock in front of it. Resolves to { url, helperUrl, token, close }. */
export async function startSpecMock({ root = resolve(here, "../../.."), port = 0, mark = true, log = () => {} } = {}) {
  const wb = createWorkbench({ root, log });
  const helperUrl = await wb.listen();
  const helperOrigin = helperUrl.replace(/\/$/u, ""), helperHost = helperOrigin.replace(/^http:\/\//u, "");
  let origin = null;
  const writeConfig = async config => {
    const res = await fetch(helperOrigin + "/api/write-config", { method: "POST", headers: { "content-type": "application/json", "x-observatory-token": wb.token }, body: JSON.stringify({ config }) });
    const v = await res.json().catch(() => ({}));
    return res.ok ? { path: v.path } : { error: v.error || "http_" + res.status };
  };
  const mock = createSpecMock({ root: wb.root, writeConfig, mark });
  const send = (res, status, body) => { res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(body)); };
  const server = createServer(async (req, res) => {
    try {
      const host = req.headers.host || "";
      const own = origin.replace(/^http:\/\//u, "");
      if (host !== own && host !== "localhost:" + server.address().port) return send(res, 421, { error: "host" });
      const path = new URL(req.url, origin).pathname;
      let raw = "";
      if (req.method === "POST") for await (const chunk of req) { raw += chunk; if (raw.length > MAX_BODY) return send(res, 413, { error: "too_large" }); }
      const fn = path.startsWith("/api/spec/") ? mock[req.method + " " + path] : null;
      if (path.startsWith("/api/spec/")) {
        const o = req.headers.origin;
        if (o && o !== "http://" + host) return send(res, 403, { error: "origin" });
        if (req.headers["x-observatory-token"] !== wb.token) return send(res, 403, { error: "token" });
        if (!fn) return send(res, 404, { error: "not_found" });
        if (!/^application\/json\b/iu.test(req.headers["content-type"] || "")) return send(res, 415, { error: "json_only" });
        let body;
        try { body = JSON.parse(raw || "{}"); } catch { return send(res, 400, { error: "json" }); }
        const r = await fn(body);
        return Array.isArray(r) ? send(res, r[0], r[1]) : send(res, 200, r);
      }
      // Everything else is the helper's, as it came: only the host (and origin, if sent) name the helper's own address.
      const headers = { ...req.headers, host: helperHost };
      if (headers.origin) headers.origin = helperOrigin;
      const up = await forward(helperOrigin, req, raw || undefined, headers);
      res.writeHead(up.statusCode, up.headers);
      up.pipe(res);
    } catch (e) { log("mock proxy: " + (e && e.message)); if (!res.headersSent) send(res, 502, { error: "mock_proxy" }); else res.end(); }
  });
  await new Promise((ok, fail) => { server.once("error", fail); server.listen(port, "127.0.0.1", ok); });
  origin = "http://127.0.0.1:" + server.address().port;
  return {
    url: origin + "/", helperUrl, token: wb.token, root: wb.root,
    close: async () => { await new Promise(done => { server.close(() => done()); server.closeAllConnections(); }); return wb.close(); },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = await startSpecMock({ log: m => console.log(new Date().toISOString() + " " + m) });
  console.log("Observatory with a MOCK spec check (not Core): " + s.url + "#new?mode=import");
  console.log("Example specs to import: tools/premium-dashboard/spec-mock/examples/");
  console.log("Offline replay only. A plan from a mock compile is shown, never confirmed or started. Ctrl+C to stop.");
  let stopping = false;
  const stop = () => { if (stopping) return; stopping = true; s.close().then(() => process.exit(0), () => process.exit(1)); };
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, stop);
}
