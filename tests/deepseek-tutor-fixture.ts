import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { TestContext } from "node:test";

export function deepseekPilot(t: TestContext, pilot: "efforts" | "five") {
  const script = resolve("scripts/research", `deepseek-tutor-${pilot}.mjs`);
  // 两个脚本都按工作目录定位真实产物。只给五题版接入它按相对路径查找的构建目录。
  const cwd = mkdtempSync(join(tmpdir(), "tutorbench-deepseek-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  if (pilot === "five") {
    symlinkSync(resolve("dist"), join(cwd, "dist"), "junction");
  }

  function invoke(args: readonly string[]) {
    return spawnSync(process.execPath, [script, ...args], {
      cwd, encoding: "utf8", timeout: 15_000,
      env: {
        ...process.env,
        DEEPSEEK_API_KEY: undefined,
        TUTOR_MODEL_API_KEY: undefined,
        CANONICAL_MODEL_HOST_TOKEN: undefined,
        TUTOR_MODEL: undefined,
      },
    });
  }
  return { cwd, invoke };
}
