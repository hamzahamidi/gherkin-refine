import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { lintFiles } from "../src/index.js";
import { ConfigError, defineConfig, effectiveConfig, findConfig, loadConfig, loadConfigObject, normalizeRuleSetting, validateConfiguration } from "../src/config/index.js";
import type { LintConfig } from "../src/types.js";

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

async function tempDirectory(): Promise<string> {
  const cwd = await mkdtemp(join(tmpdir(), "gherkin-refine-config-"));
  directories.push(cwd);
  return cwd;
}

describe("TypeScript configuration on older Node.js", () => {
  it.skipIf(Boolean((process.features as { typescript?: unknown }).typescript))("explains the Node.js requirement instead of failing to import", async () => {
    const cwd = await tempDirectory();
    await writeFile(join(cwd, "gherkin-refine.config.ts"), "export default { extends: [] };\n");
    await expect(loadConfig(cwd)).rejects.toThrow("TypeScript configuration needs Node.js 22.18 or later");
  });
});

describe("configuration validation", () => {
  it.each([
    [null, "must export an object"],
    [[], "must export an object"],
    [{ extends: "recommended" }, "extends"],
    [{ extends: [false] }, "extends"],
    [{ rules: [] }, "rules"],
    [{ overrides: {} }, "overrides"],
    [{ overrides: [null] }, "overrides"],
    [{ ignores: [1] }, "ignores"],
    [{ plugins: "demo" }, "plugins"],
    [{ plugins: [1] }, "plugins"],
    [{ reportUnusedDisableDirectives: "yes" }, "reportUnusedDisableDirectives"],
    [{ maxConcurrency: 0 }, "maxConcurrency"],
    [{ maxFixPasses: 1.5 }, "maxFixPasses"],
    [{ overrides: [{ files: [] }] }, "requires files"],
    [{ overrides: [{ files: [1] }] }, "requires files"],
    [{ overrides: [{ files: "*.feature", rules: [] }] }, "rules"],
    [{ overrides: [{ files: "*.feature", ignores: [false] }] }, "ignores"],
    [{ rules: { "name-length": [] } }, "Rule setting arrays"],
    [{ overrides: [{ files: "*.feature", rules: { "name-length": ["warn", {}, {}] } }] }, "Rule setting arrays"],
    [{ rules: { "name-length": "warning" } }, "Invalid rule severity"]
  ])("rejects invalid config %j", async (input, message) => {
    await expect(loadConfigObject(await tempDirectory(), input as LintConfig)).rejects.toThrow(message);
  });

  it.each([[0, "off"], [1, "warn"], [2, "error"], ["off", "off"], ["warn", "warn"], ["error", "error"]] as const)(
    "normalizes severity %s without losing options", (input, severity) => {
      expect(normalizeRuleSetting(input)).toEqual({ severity, options: undefined });
      expect(normalizeRuleSetting([input, { max: 20 }])).toEqual({ severity, options: { max: 20 } });
    }
  );

  it("retains defineConfig identity and merges overrides and ignore patterns", async () => {
    const input = { extends: [] as const, ignores: ["ignored/**"], rules: { "name-length": "warn" as const }, overrides: [
      { files: ["legacy/*.feature"], rules: { "name-length": "off" as const }, ignores: ["legacy/skip.feature"] },
      { files: "other/*.feature" }
    ] };
    expect(defineConfig(input)).toBe(input);
    const cwd = await tempDirectory();
    const loaded = await loadConfigObject(cwd, input);
    expect(effectiveConfig(loaded, join(cwd, "legacy", "one.feature"), cwd).rules.get("name-length")?.severity).toBe("off");
    expect(effectiveConfig(loaded, "legacy/skip.feature", cwd).ignored).toBe(true);
    expect(effectiveConfig(loaded, "ignored/one.feature", cwd).ignored).toBe(true);
    expect(effectiveConfig(loaded, ".\\other\\one.feature", cwd).ignored).toBe(false);
  });

  it("validates unmatched overrides and rejects unknown presets", async () => {
    const cwd = await tempDirectory();
    const loaded = await loadConfigObject(cwd, { extends: [], overrides: [{ files: "absent/**", rules: { "name-length": ["error", { max: 0 }] } }] });
    expect(() => validateConfiguration(loaded)).toThrow("configuration override");
    await expect(loadConfigObject(cwd, { extends: ["missing/preset"] })).rejects.toThrow("Unknown configuration preset");
  });

  it("finds parent configuration and respects explicit ESM and JSON paths", async () => {
    const cwd = await tempDirectory();
    const nested = join(cwd, "nested");
    await mkdir(nested);
    const json = join(cwd, "gherkin-refine.config.json");
    await writeFile(json, JSON.stringify({ extends: [], rules: { "name-length": "warn" } }));
    expect(await findConfig(nested)).toBe(json);
    expect((await loadConfig(nested)).config.rules).toEqual({ "name-length": "warn" });
    await writeFile(join(cwd, "named.mjs"), 'export const rules = { "name-length": "off" };');
    expect((await loadConfig(cwd, "named.mjs")).config.rules?.["name-length"]).toBe("off");
    await writeFile(join(cwd, "broken.json"), "{");
    await expect(loadConfig(cwd, "broken.json")).rejects.toThrow("Could not load configuration");
    await writeFile(join(cwd, "throw.mjs"), 'throw "configuration failed";');
    await expect(loadConfig(cwd, "throw.mjs")).rejects.toThrow("configuration failed");
    await expect(loadConfig(cwd, "missing.json")).rejects.toBeInstanceOf(ConfigError);
  });
});

describe("plugin configuration", () => {
  it("resolves plugins beside an explicit config and qualifies preset override rules", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "gherkin-refine-config-"));
    directories.push(cwd);
    const configDirectory = join(cwd, "config");
    const pluginDirectory = join(configDirectory, "node_modules", "gherkinlint-plugin-demo");
    await mkdir(pluginDirectory, { recursive: true });
    await mkdir(join(cwd, "features"), { recursive: true });
    await mkdir(join(cwd, "legacy"), { recursive: true });
    await writeFile(join(configDirectory, "gherkin-refine.config.mjs"), `
      import demo from "gherkinlint-plugin-demo";
      export default { plugins: { demo }, extends: ["demo/recommended"] };
    `);
    await writeFile(join(pluginDirectory, "package.json"), JSON.stringify({
      name: "gherkinlint-plugin-demo",
      type: "module",
      main: "index.mjs"
    }));
    await writeFile(join(pluginDirectory, "index.mjs"), `export default {
      rules: {
        check: {
          meta: { description: "Fixture rule", category: "correctness", recommended: false },
          run({ report }) { report({ message: "Fixture finding", start: { line: 1, column: 1 } }); }
        }
      },
      configs: {
        recommended: {
          rules: { check: "warn" },
          overrides: [{ files: "legacy/*.feature", rules: { check: "off" } }]
        }
      }
    };`);
    const featurePath = join(cwd, "features", "current.feature");
    const legacyPath = join(cwd, "legacy", "old.feature");
    await writeFile(featurePath, "Feature: Current\n");
    await writeFile(legacyPath, "Feature: Legacy\n");

    const result = await lintFiles([featurePath, legacyPath], {
      cwd,
      configPath: "config/gherkin-refine.config.mjs"
    });

    expect(result.results.map(({ filePath, diagnostics }) => [filePath, diagnostics.map(({ ruleId }) => ruleId)])).toEqual([
      ["features/current.feature", ["demo/check"]],
      ["legacy/old.feature", []]
    ]);
  });
});

describe("explicit plugin names", () => {
  it.each(["mjs", "ts"])("registers imported plugins and presets from a %s config", async (extension) => {
    const cwd = await tempDirectory();
    await mkdir(join(cwd, "local"));
    await mkdir(join(cwd, "another"));
    const plugin = (message: string) => `export default {
      rules: { check: { meta: { description: "fixture", category: "correctness", recommended: false }, run({ report }) {
        report({ message: ${JSON.stringify(message)}, start: { line: 1, column: 1 } });
      } } }, configs: { preset: { rules: { check: "warn" } } }
    };`;
    await writeFile(join(cwd, "local", "shared.mjs"), plugin("local"));
    await writeFile(join(cwd, "another", "shared.mjs"), plugin("another"));
    await writeFile(join(cwd, `gherkin-refine.config.${extension}`), `
      import local from "./local/shared.mjs";
      import another from "./another/shared.mjs";
      export default { plugins: { local, another }, extends: ["local/preset", "another/preset"] };
    `);
    await writeFile(join(cwd, "a.feature"), "Feature: Example\n");
    const result = await lintFiles(["a.feature"], { cwd });
    expect(result.results[0]?.diagnostics).toMatchObject([
      { ruleId: "another/check", severity: "warn", message: "another" },
      { ruleId: "local/check", severity: "warn", message: "local" }
    ]);
  });

  it("uses the entry selected by the config for ESM and CommonJS", async () => {
    const cwd = await tempDirectory();
    const modules = join(cwd, "node_modules");
    await mkdir(join(modules, "dual"), { recursive: true });
    await mkdir(join(modules, "esm-only"));
    await writeFile(join(modules, "dual", "package.json"), '{"exports":{"import":"./import.mjs","require":"./require.cjs"}}');
    await writeFile(join(modules, "esm-only", "package.json"), '{"exports":{"import":"./index.mjs"}}');
    await writeFile(join(modules, "dual", "import.mjs"), 'export default { configs: { esm: {} } };');
    await writeFile(join(modules, "dual", "require.cjs"), 'module.exports = { configs: { commonjs: {} } };');
    await writeFile(join(modules, "esm-only", "index.mjs"), 'export default { configs: { only: {} } };');
    await writeFile(join(cwd, "gherkin-refine.config.mjs"), `
      import { createRequire } from "node:module";
      import dual from "dual";
      import only from "esm-only";
      const require = createRequire(import.meta.url);
      export default {
        plugins: { dual, only, commonjs: require("dual") },
        extends: ["dual/esm", "only/only", "commonjs/commonjs"]
      };
    `);
    const loaded = await loadConfig(cwd);
    expect(loaded.pluginNames).toEqual(["dual", "only", "commonjs"]);
  });

  it.each([{ "": {} }, { "a/b": {} }, { team: "package-name" }])("rejects malformed plugin maps %j", async (plugins) => {
    await expect(loadConfigObject(await tempDirectory(), { plugins } as LintConfig)).rejects.toThrow("imported plugin object");
  });
});
