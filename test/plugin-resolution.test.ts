import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { ConfigError, lintFiles, lintText, type PluginModule } from "../src/index.js";

it("explains how to migrate string plugins from JSON", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "gherkin-plugin-migration-"));
  try {
    await writeFile(join(cwd, "gherkin-refine.config.json"), '{"plugins":["gherkin-refine-plugin-team"]}');
    await expect(lintFiles(["."], { cwd })).rejects.toThrow("Import each plugin from a JS or TS config");
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

it("rejects a conflicting qualified rule across file and project registries", async () => {
  const meta = { description: "fixture", category: "correctness", recommended: false } as const;
  const team: PluginModule = { rules: { check: { meta, run() {} } } };
  const duplicate: PluginModule = { projectRules: { "team/check": { meta, run() {} } } };
  const lint = lintText("Feature: Example\n", { config: { plugins: { team, duplicate } } });
  await expect(lint).rejects.toBeInstanceOf(ConfigError);
  await expect(lint).rejects.toThrow('Plugin rule "team/check" is already registered.');
});
