// Loaded with `node --import` by `npm test`: tests never reach a live provider.
// Every socket to a host other than this machine fails, and provider API keys
// from the developer's shell are removed, so a test cannot spend money or send
// benchmark content out by accident. Child Node processes inherit the guard.
import net from "node:net";

const marker = "TUTORBENCH_TEST_NETWORK_GUARD";

if (process.env[marker] !== "1") {
  // First process of the run: drop inherited credentials once. Children keep
  // whatever a test passes them on purpose (usually fixture values).
  for (const name of Object.keys(process.env)) {
    if (/_API_KEY$/u.test(name)) {
      delete process.env[name];
    }
  }
  process.env[marker] = "1";
  const self = `--import=${import.meta.url}`;
  const inherited = process.env.NODE_OPTIONS ?? "";
  if (!inherited.includes("test-network-guard.mjs")) {
    process.env.NODE_OPTIONS = `${inherited} ${self}`.trim();
  }
}

const loopback = /^(?:localhost|.+\.localhost|127(?:\.\d{1,3}){3}|::1|\[::1\]|::ffff:127(?:\.\d{1,3}){3}|0\.0\.0\.0)$/iu;

function destination(args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (first !== null && typeof first === "object") {
    if (typeof first.path === "string") {
      return undefined; // Unix socket or named pipe on this machine.
    }
    return String(first.host ?? first.hostname ?? "localhost");
  }
  if (typeof first === "string" && !/^\d+$/u.test(first)) {
    return undefined; // IPC path.
  }
  const host = Array.isArray(args[0]) ? undefined : args[1];
  return typeof host === "string" ? host : "localhost";
}

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function guardedConnect(...args) {
  const host = destination(args);
  if (host !== undefined && !loopback.test(host)) {
    const error = new Error(
      `Blocked a live network call to ${host} during tests. Tests must use local fixtures or a mock; live provider runs need the user's explicit approval and are never part of npm test.`,
    );
    error.code = "TUTORBENCH_LIVE_NETWORK_BLOCKED";
    process.nextTick(() => this.destroy(error));
    return this;
  }
  return connect.apply(this, args);
};
