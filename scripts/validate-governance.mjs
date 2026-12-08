import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const repositoryRoot = resolve(fileURLToPath(new URL("../", import.meta.url)));

const requiredRepositoryFiles = [
  "LICENSE",
  "LICENSES.md",
  "LICENSES/CC-BY-4.0.txt",
  "LICENSES/BRAND-POLICY.md",
  "NOTICE",
  "docs/licensing.md",
  "CONTRIBUTING.md",
  "CODE_OF_CONDUCT.md",
  "SECURITY.md",
  "CITATION.cff",
  "CHARTER.md",
  "CHARTER.zh-CN.md",
];

const requiredPackageFiles = [
  "LICENSE",
  "LICENSES.md",
  "LICENSES/CC-BY-4.0.txt",
  "LICENSES/BRAND-POLICY.md",
  "NOTICE",
  "docs/licensing.md",
  "assets/brand/tutorbench/web/",
  "assets/brand/tutorbench/raster/",
];

function assertCondition(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function readRepositoryFile(relativePath) {
  return readFile(join(repositoryRoot, relativePath), "utf8");
}

async function validateAgentEntryPoints() {
  const routes = ["docs/README.md", ".agents/skills/tutor-benchmark-engineering/SKILL.md"];
  const instructions = await readRepositoryFile("AGENTS.md");
  for (const route of routes) {
    assertCondition(instructions.includes("(" + route + ")"), "AGENTS.md is missing a link to " + route);
  }

  // 检查指令入口和现有回链。Charter 依赖 AGENTS.md 的隐私章节锚点。
  const headingAnchors = new Set(
    Array.from(instructions.matchAll(/^#{1,6} +(.+)$/gmu), ([, heading]) =>
      heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/ +/gu, "-"),
    ),
  );
  const sources = ["AGENTS.md", ...routes, "docs/research-promotion-policy-v0.1.md", "CHARTER.md", "CHARTER.zh-CN.md"];
  for (const source of sources) {
    const content = source === "AGENTS.md" ? instructions : await readRepositoryFile(source);
    for (const [link, path, fragment] of content.matchAll(/\]\(([^()\s#]+\.md)(?:#([^()\s]+))?\)/gu)) {
      if (/^(?:[a-z][a-z\d+.-]*:|\/)/iu.test(path)) {
        continue;
      }
      const target = resolve(repositoryRoot, dirname(source), path);
      const info = await stat(target).catch(() => undefined);
      assertCondition(info?.isFile(), "Broken Markdown link in " + source + ": " + link);
      if (fragment !== undefined && target === join(repositoryRoot, "AGENTS.md")) {
        assertCondition(headingAnchors.has(fragment), "Broken AGENTS.md anchor in " + source + ": " + link);
      }
    }
  }
}

async function main() {
  for (const relativePath of requiredRepositoryFiles) {
    const content = await readRepositoryFile(relativePath);
    assertCondition(content.trim().length > 0, `Governance file is empty: ${relativePath}`);
  }

  const apache = await readRepositoryFile("LICENSE");
  assertCondition(
    /Apache License\s+Version 2\.0, January 2004/.test(apache) &&
      /TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION/.test(apache) &&
      /END OF TERMS AND CONDITIONS/.test(apache),
    "LICENSE is not the standard Apache License 2.0 text.",
  );

  const contentLicense = await readRepositoryFile("LICENSES/CC-BY-4.0.txt");
  assertCondition(
    /Creative Commons Attribution 4\.0 International/.test(contentLicense) &&
      /creativecommons\.org\/licenses\/by\/4\.0\/legalcode/.test(contentLicense),
    "CC BY 4.0 pointer is missing its canonical legal-code reference.",
  );

  const licenseMap = await readRepositoryFile("LICENSES.md");
  assertCondition(
    /Software implementation.*Apache-2\.0/s.test(licenseMap) &&
      /Authored benchmark, dataset, and evaluation content.*CC-BY-4\.0/s.test(licenseMap) &&
      /TutorBench name and brand assets.*TutorBench Brand Policy/s.test(licenseMap),
    "LICENSES.md does not declare all three TutorBench license scopes.",
  );

  const brandPolicy = await readRepositoryFile("LICENSES/BRAND-POLICY.md");
  assertCondition(
    /not grant unrestricted permission/i.test(brandPolicy) &&
      /Derived from TutorBench/.test(brandPolicy) &&
      /Official TutorBench/.test(brandPolicy),
    "TutorBench Brand Policy is missing its referential and official-identity boundaries.",
  );

  const packageJson = JSON.parse(await readRepositoryFile("package.json"));
  assertCondition(
    packageJson.license === "SEE LICENSE IN LICENSES.md",
    "package.json must point consumers to the multi-license scope manifest.",
  );
  const configuredPackageFiles = new Set(
    Array.isArray(packageJson.files) ? packageJson.files.map((value) => String(value)) : [],
  );
  for (const relativePath of requiredPackageFiles) {
    assertCondition(
      configuredPackageFiles.has(relativePath),
      `package.json files is missing ${relativePath}.`,
    );
  }

  const readme = await readRepositoryFile("README.md");
  for (const link of [
    "(LICENSE)",
    "(docs/licensing.md)",
    "(LICENSES/CC-BY-4.0.txt)",
    "(LICENSES/BRAND-POLICY.md)",
    "(CONTRIBUTING.md)",
    "(SECURITY.md)",
    "(AGENTS.md)",
  ]) {
    assertCondition(readme.includes(link), `README is missing governance link ${link}.`);
  }

  await validateAgentEntryPoints();

  console.log(
    `Governance validation passed: ${requiredRepositoryFiles.length} repository files and ${requiredPackageFiles.length} package entries. Agent entry points validated.`,
  );
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Governance validation failed.");
  process.exitCode = 1;
}
