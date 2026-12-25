import { lstat, readdir, readFile } from "node:fs/promises";
import { extname, resolve, join } from "node:path";

const outputDirectory = resolve(process.cwd(), process.argv[2] ?? "website/dist");
const requiredFiles = [
  "assets/home.css",
  "assets/about.css",
  "assets/blog.css",
  "assets/models.css",
  "assets/benchmark.css",
  "assets/case-detail.css",
  "assets/run.css",
  "assets/explorers.css",
  "assets/docs.css",
  "assets/not-found.css",
  "assets/micro-review.css",
  "assets/micro-review.js",
  "micro-review/index.html",
  "zh-cn/micro-review/index.html",
  "data/index.html",
  ...["home-hero-bg", "home-open-data-bg", "home-blog-01", "home-blog-02", "home-blog-03", "foliage-left-near", "foliage-left-mid", "foliage-right-mid", "foliage-right-near"].map((name) => `assets/${name}.webp`),
  "assets/botanical/svg/about-botanical.svg",
  "assets/botanical/svg/community-botanical.svg",
  "assets/botanical/svg/models-botanical.svg",
  "assets/botanical/images/about-botanical-photo.jpg",
  "assets/botanical/images/community-botanical-photo.jpg",
  "assets/botanical/images/models-botanical-photo.jpg",
  "index.html",
  "404.html",
  "leaderboard/index.html",
  "models/index.html",
  "models/profile/index.html",
  "data/cases/index.html",
  "data/heatmap/index.html",
  "data/trials/index.html",
  "run/index.html",
  "methodology/index.html",
  "docs/index.html",
  "about/index.html",
  "community/index.html",
  "zh-cn/index.html",
  "zh-cn/404.html",
  "zh-cn/leaderboard/index.html",
  "zh-cn/data/index.html",
  "zh-cn/data/cases/index.html",
  "zh-cn/run/index.html",
  "zh-cn/methodology/index.html",
  "zh-cn/docs/index.html",
  "zh-cn/about/index.html",
  "zh-cn/community/index.html",
  "zh-cn/blog/index.html",
  "assets/styles.css",
  "assets/site.js",
  "assets/brand/tutorbench/web/tutorbench-mark.svg",
  "assets/brand/tutorbench/web/tutorbench-mark-mono-dark.svg",
  "assets/brand/tutorbench/web/tutorbench-mark-mono-light.svg",
  "assets/brand/tutorbench/web/tutorbench-mark-small.svg",
  "assets/brand/tutorbench/web/tutorbench-app-icon.svg",
  "assets/brand/tutorbench/raster/favicon-16.png",
  "assets/brand/tutorbench/raster/favicon-32.png",
  "assets/brand/tutorbench/raster/favicon.ico",
  "public-data/benchmark.json",
  "public-data/cases.json",
  "public-data/models.json",
  "public-data/trials.json",
  // the published Spectrum site (website/prototypes/spectrum)
  "spectrum.css",
  "home.css",
  "fonts.css",
  "assets/fonts/noto-serif-sc.woff2",
  "assets/fonts/noto-serif-sc-base.woff2",
  "assets/fonts/noto-serif-sc-core.woff2",
  "assets/fonts/noto-sans-sc.woff2",
  "assets/fonts/noto-sans-sc-base.woff2",
  "assets/fonts/noto-sans-sc-core.woff2",
  "spectrum.js",
  "search.js",
  "search-en.json",
  "search-zh.json",
  "assets/fonts/noto-serif-sc-01.woff2",
  "assets/fonts/noto-sans-sc-01.woff2",
  "cover.js",
  "assets/cover/K_000.webp",
  "assets/cover-m/K_000.webp",
  // the moving pictures as reels, the pages' own font sheets, and what keeps files between visits (README, "Fonts and speed")
  "reel.js",
  "reel-worker.js",
  "assets/cover/reel-00.ivf",
  "assets/cover-m/reel-00.ivf",
  "assets/arch/f/reel-00.ivf",
  "fonts-more.css",
  "fonts/latin.css",
  "fonts/zh-cn.css",
  "sw.js",
  "assets/logo/favicon.svg",
  "zh-cn/models/profile/index.html",
];
const forbiddenContent = [
  /OPENAI_API_KEY/i,
  /\bAuthorization\s*[:=]/i,
  /\bapiKey\s*[:=]/i,
  /rawProviderPayload/i,
  /evaluatorOnly/i,
  /groundTruth/i,
  /knownMisconception/i,
  /hiddenReasoning/i,
  /private calibration reviewer data/i,
];

function assertCondition(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function collectFiles(directory, relativeDirectory = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relativePath = relativeDirectory
      ? join(relativeDirectory, entry.name)
      : entry.name;
    const absolutePath = join(directory, entry.name);
    const stats = await lstat(absolutePath);
    assertCondition(!stats.isSymbolicLink(), `Website artifact contains a symbolic link: ${relativePath}`);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(absolutePath, relativePath)));
    } else if (entry.isFile()) {
      files.push({ absolutePath, relativePath: relativePath.replaceAll("\\", "/") });
    }
  }
  return files;
}

async function main() {
  const files = await collectFiles(outputDirectory);
  const filePaths = new Set(files.map((file) => file.relativePath));
  for (const requiredFile of requiredFiles) {
    assertCondition(filePaths.has(requiredFile), `Website artifact is missing ${requiredFile}.`);
  }

  let checkedBytes = 0;
  for (const file of files) {
    const content = await readFile(file.absolutePath);
    checkedBytes += content.byteLength;
    if ([".css", ".html", ".js", ".json", ".svg"].includes(extname(file.relativePath).toLowerCase())) {
      const textContent = content.toString("utf8");
      for (const pattern of forbiddenContent) {
        assertCondition(
          !pattern.test(textContent),
          `Website artifact contains forbidden public data (${pattern}): ${file.relativePath}`,
        );
      }
      assertCondition(
        !/(?:href|src)=["']https?:\/\/(?:localhost|127\.0\.0\.1)(?::|\/)/i.test(textContent),
        `Website artifact contains an absolute local asset reference: ${file.relativePath}`,
      );
    }
  }

  console.log(
    `Website artifact smoke passed: ${files.length} files, ${checkedBytes} bytes, ${requiredFiles.length} required paths.`,
  );
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Website artifact smoke failed.");
  process.exitCode = 1;
}
