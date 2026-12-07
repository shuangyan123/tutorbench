import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer, request } from "node:http";
import { test } from "node:test";

// Runs under `npm test`, which loads scripts/test-network-guard.mjs first.
const quick = { timeout: 10_000 };

test("npm test loads the network guard", () => {
  assert.equal(process.env.TUTORBENCH_TEST_NETWORK_GUARD, "1", "npm test must run node with --import ./scripts/test-network-guard.mjs");
});

test("tests cannot reach a remote host through fetch", quick, async () => {
  const error = await fetch("https://api.openai.com/v1/models").then(() => undefined, (failure) => failure);
  assert.ok(error instanceof Error, "fetch to a remote host must fail");
  assert.equal(error.cause?.code, "TUTORBENCH_LIVE_NETWORK_BLOCKED");
});

test("tests cannot reach a remote host through node:http", quick, async () => {
  const code = await new Promise((resolve) => {
    const req = request("http://example.com/", () => resolve("connected"));
    req.on("error", (failure) => resolve(failure.code));
    req.end();
  });
  assert.equal(code, "TUTORBENCH_LIVE_NETWORK_BLOCKED");
});

test("tests can still use a server on this machine", quick, async (t) => {
  const server = createServer((_request, response) => response.end("ok"));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { port } = server.address();
  assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), "ok");
  assert.equal(await (await fetch(`http://localhost:${port}/`)).text(), "ok");
});

test("child Node processes inherit the guard and no shell API keys", quick, () => {
  const child = spawnSync(
    process.execPath,
    ["-e", "fetch('https://api.deepseek.com').then(()=>'open',e=>e.cause?.code).then(c=>console.log(JSON.stringify({c,keys:Object.keys(process.env).filter(k=>/_API_KEY$/.test(k))})))"],
    { encoding: "utf8" },
  );
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout), { c: "TUTORBENCH_LIVE_NETWORK_BLOCKED", keys: [] });
});
