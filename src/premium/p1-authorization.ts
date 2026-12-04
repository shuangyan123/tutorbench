import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { invalid } from "./schema.js";
import { p1R1Contract } from "./p1-r1.js";
import { p1FTContract } from "./p1-ft.js";

const expectedProviders = ["qianwencn", "mistral", "minimaxcn"];
export function verifyP1Authorization(
  requestPath: string | undefined, configPath: string, out: string, planHash: string, matrixHash: string,
  cap: number, resume: boolean, r1Sha256?: string, ftSha256?: string,
) {
  if (!requestPath) invalid("pilot.p1_authorization_required");
  const load = (path: string) => JSON.parse(readFileSync(path, "utf8"));
  const digest = (path: string) => "sha256:" + createHash("sha256").update(readFileSync(path)).digest("hex");
  const permit = load(requestPath);
  const task = permit.taskId;
  if (typeof task !== "string" || !/^pq01-p1-v5-[a-z0-9-]{1,42}$/u.test(task) ||
      task !== process.env.PROVIDER_TASK_ID || permit.configSha256 !== digest(configPath) ||
      permit.output !== resolve(out) || permit.planSha256 !== planHash ||
      permit.matrixSha256 !== matrixHash || permit.maxUsd !== cap ||
      permit.mode !== (resume ? "resume" : "new")) invalid("pilot.p1_authorization_scope");
  if (permit.r1Sha256 !== r1Sha256 ||
      (r1Sha256 && (!resume || cap !== 22 || !/^pq01-p1-v5-r1-[a-f0-9]{32}$/u.test(task))))
    invalid("pilot.p1_r1_authorization_scope");
  if (permit.ftSha256 !== ftSha256 || (ftSha256 && (r1Sha256 || !resume || cap !== 22 ||
      !/^pq01-p1-v5-ft1-[a-f0-9]{32}$/u.test(task)))) invalid("pilot.p1_ft_authorization_scope");

  const grantPath = join(dirname(resolve(requestPath)), "launcher", "Tasks", task + ".json");
  const grant = load(grantPath);
  if (grant.id !== task || grant.maxUsd !== cap || !Number.isSafeInteger(grant.expires) ||
      grant.expires <= Date.now() / 1000 || JSON.stringify(grant.provider) !== JSON.stringify(expectedProviders) ||
      !Array.isArray(grant.bound) ||
      !grant.bound.some((f: { path: string; hash: string }) => typeof f.path === "string" && typeof f.hash === "string" &&
        resolve(f.path) === resolve(requestPath) && "sha256:" + f.hash.toLowerCase() === digest(requestPath)) ||
      !grant.bound.some((f: { path: string; hash: string }) => typeof f.path === "string" && typeof f.hash === "string" &&
        resolve(f.path) === resolve(configPath) && "sha256:" + f.hash.toLowerCase() === permit.configSha256))
    invalid("pilot.p1_authorization_grant");
  if (r1Sha256) {
    const contract = resolve(out, p1R1Contract);
    if (digest(contract) !== r1Sha256 || !grant.bound.some((f: { path: string; hash: string }) =>
      typeof f.path === "string" && typeof f.hash === "string" && resolve(f.path) === contract &&
      "sha256:" + f.hash.toLowerCase() === r1Sha256)) invalid("pilot.p1_r1_authorization_grant");
  }
  if (ftSha256) {
    const contract = resolve(out, p1FTContract);
    if (digest(contract) !== ftSha256 || !grant.bound.some((f: { path: string; hash: string }) =>
      typeof f.path === "string" && typeof f.hash === "string" && resolve(f.path) === contract &&
      "sha256:" + f.hash.toLowerCase() === ftSha256)) invalid("pilot.p1_ft_authorization_grant");
  }
  const claim = grantPath + ".used";
  const claimedAt = Date.parse(readFileSync(claim, "utf8").trim());
  if (!Number.isFinite(claimedAt) || claimedAt >= grant.expires * 1000 || claimedAt > Date.now() ||
      !statSync(claim).isFile() || basename(requestPath) !== task + ".authorization.json")
    invalid("pilot.p1_authorization_claim");
  if (resume) {
    const stopPath = join(out, "stop.json");
    if (existsSync(stopPath) && load(stopPath).reason === "j6_unreachable") invalid("pilot.p1_closed_j6");
    if (digest(join(out, ".p1.sqlite")) !== permit.ledgerSha256) invalid("pilot.p1_authorization_snapshot");
  } else if (permit.ledgerSha256 !== null || existsSync(out)) invalid("pilot.p1_authorization_snapshot");
  return { taskId: task, grantSha256: digest(grantPath), claimSha256: digest(claim),
    ...(r1Sha256 && { r1Sha256, effectiveAt: new Date(claimedAt).toISOString() }),
    ...(ftSha256 && { ftSha256, effectiveAt: new Date(claimedAt).toISOString() }) };
}
