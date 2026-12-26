import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

// Architecture boundaries, enforced here instead of described in AGENTS.md.
// Flow: Scenario -> TutorUnderTest adapter -> Tutor output -> evaluator -> result -> report.
const reviewWorkspace = {
  regex: "^(dexie|electron)(/|$)",
  message: "TutorBench stays independent of Review Workspace: no Dexie or Electron imports.",
};
const providerSdks = {
  regex: "^(openai|@google/genai)(/|$)",
  message: "Provider SDKs belong in src/providers/ only.",
};
const providerLayers = {
  group: ["**/providers/**", "**/transport/**"],
  message: "Core benchmark layers stay provider-independent; provider transport and metadata belong in an adapter or src/providers/.",
};
const entryLayers = {
  group: ["**/cli/**", "**/site/**", "**/premium/**", "**/research/**", "**/experiments/**"],
  message: "Core benchmark layers must not depend on CLI, website, premium or research code.",
};
const tutorExecution = {
  group: ["**/runner/**", "**/adapters/**", "**/providers/**", "**/transport/**", "**/collection/**", "**/judge/**"],
  message: "The website consumes public benchmark artifacts; it never executes Tutors or Judges.",
};
const restrict = (...patterns) => ["error", { patterns }];
const coreLayers = ["contracts", "evaluators", "scoring", "datasets", "corpus", "reporting", "runner"]
  .map((layer) => `src/${layer}/**/*.ts`);

// import() takes a URL. A Windows path such as C:\repo\dist\x.js is not one, so build it
// with pathToFileURL(path).href; npm run verify then works on the user's Windows machine too.
const windowsSafeImport = {
  selector: "ImportExpression[source.type='CallExpression']:matches([source.callee.name=/^(join|resolve)$/], [source.callee.property.name=/^(join|resolve)$/])",
  message: "Pass import() a URL: import(pathToFileURL(path).href). A Windows absolute path is not a URL.",
};

// Benchmark integrity: a failing test is evidence, not something to switch off.
const testRunnerNames = "/^(test|it|describe|suite)$/";
const noDisabledTests = [
  "error",
  windowsSafeImport,
  {
    selector: `CallExpression[callee.object.name=${testRunnerNames}][callee.property.name=/^(skip|only|todo)$/]`,
    message: "Do not skip, focus or todo tests. A test that truly cannot run here needs a runtime condition such as { skip: !isWindows }.",
  },
  {
    selector: `CallExpression[callee.name=${testRunnerNames}] > ObjectExpression > Property[key.name=/^(skip|only|todo)$/][value.type="Literal"]`,
    message: "Do not skip, focus or todo tests with a constant. Use a runtime condition such as { skip: !isWindows }.",
  },
];

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      // the built sites (gitignored): their page scripts ship without the source's /* global */ comments
      "website/dist/**",
      "website/legacy-dist/**",
      "website/private-dist/**",
      "services/community-review-service/dist/**",
      "node_modules/**",
      "coverage/**",
      "results/**",
      "artifacts/**",
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.ts"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" },
      ],
      "no-restricted-imports": restrict(reviewWorkspace),
      "no-restricted-syntax": ["error", windowsSafeImport],
    },
  },
  {
    files: ["src/**/*.ts"],
    ignores: ["src/providers/**"],
    rules: { "no-restricted-imports": restrict(reviewWorkspace, providerSdks) },
  },
  {
    files: coreLayers,
    rules: { "no-restricted-imports": restrict(reviewWorkspace, providerSdks, providerLayers, entryLayers) },
  },
  {
    files: ["src/site/**/*.ts"],
    rules: { "no-restricted-imports": restrict(reviewWorkspace, providerSdks, tutorExecution) },
  },
  {
    files: ["**/*.js", "**/*.mjs"],
    rules: {
      "no-restricted-imports": restrict(reviewWorkspace),
      "no-restricted-syntax": ["error", windowsSafeImport],
    },
  },
  {
    files: ["tests/**/*.ts", "**/*.test.mjs", "services/community-review-service/tests/**/*.ts"],
    rules: { "no-restricted-syntax": noDisabledTests },
  },
  {
    files: ["scripts/**/*.mjs", "examples/**/*.mjs"],
    languageOptions: {
      globals: {
        AbortController: "readonly",
        Buffer: "readonly",
        clearTimeout: "readonly",
        console: "readonly",
        fetch: "readonly",
        performance: "readonly",
        process: "readonly",
        setTimeout: "readonly",
        URL: "readonly",
      },
    },
  },
  {
    files: ["tools/premium-dashboard/**/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: {
        Blob: "readonly",
        clearTimeout: "readonly",
        document: "readonly",
        history: "readonly",
        localStorage: "readonly",
        location: "readonly",
        navigator: "readonly",
        Node: "readonly",
        sessionStorage: "readonly",
        setTimeout: "readonly",
        TextEncoder: "readonly",
        URL: "readonly",
        URLSearchParams: "readonly",
        window: "readonly",
      },
    },
  },
  {
    files: ["tools/premium-dashboard/**/*.mjs"],
    languageOptions: {
      globals: {
        console: "readonly",
        process: "readonly",
        TextDecoder: "readonly",
      },
    },
  },
);
