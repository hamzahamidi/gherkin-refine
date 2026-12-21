import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";

const directories: string[] = [];
const cliPath = join(process.cwd(), "dist", "cli.js");

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("CLI", () => {
  it("keeps JSON stdout clean and uses exit code 1 for lint findings", () => {
    const run = spawnSync(process.execPath, [cliPath, "--stdin", "--stdin-filename", "features/input.feature", "--format", "json"], {
      input: "Feature: F\n  @a @a\n  Scenario: S\n",
      encoding: "utf8"
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toBe("");
    const output = JSON.parse(run.stdout);
    expect(output.schemaVersion).toBe(1);
    expect(output.summary.errors).toBe(1);
  });

  it("uses exit code 2 for invalid configuration and supports rule introspection", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gherkinlint-cli-"));
    directories.push(directory);
    const configPath = join(directory, "invalid.json");
    await writeFile(configPath, JSON.stringify({ rules: { "not-a-rule": "error" } }));
    const invalid = spawnSync(process.execPath, [cliPath, "--stdin", "--config", configPath], {
      cwd: directory,
      input: "Feature: F\n",
      encoding: "utf8"
    });
    expect(invalid.status).toBe(2);
    expect(invalid.stderr).toContain("Unknown rule");
    const listed = spawnSync(process.execPath, [cliPath, "--list-rules", "--format", "json"], { encoding: "utf8" });
    expect(JSON.parse(listed.stdout).rules.some((rule: { id: string }) => rule.id === "no-duplicate-tags")).toBe(true);
  });

  it.each([["a.feature"], ["--stdin"]])("registers plugins once when linting with %s", async (inputArg) => {
    const directory = await mkdtemp(join(tmpdir(), "gherkinlint-cli-"));
    directories.push(directory);
    const feature = "Feature: Example\n  Scenario: Test\n    Given a step\n";
    await writeFile(join(directory, "a.feature"), feature);
    await writeFile(join(directory, "package.json"), JSON.stringify({ name: "fixture" }));
    await writeFile(join(directory, "gherkin-refine.config.mjs"), 'import plugin from "./plugin.mjs"; export default { plugins: { fixture: plugin } };');
    await writeFile(join(directory, "plugin.mjs"), 'export default { get rules() { console.error("registered"); return {}; } };');
    const run = spawnSync(process.execPath, [cliPath, inputArg, "--format", "json"], {
      cwd: directory,
      input: feature,
      encoding: "utf8"
    });
    expect(run.status).toBe(0);
    expect(run.stderr.trim()).toBe("registered");
    expect(JSON.parse(run.stdout).summary.files).toBe(1);
  });

  it.each([
    [{ "unknown-rule": "error" }, "Unknown rule"],
    [{ "scenario-size": ["error", { maxSteps: 0 }] }, "Invalid options"]
  ])("rejects invalid rule settings in an unmatched override in lint and config inspection", async (rules, message) => {
    const directory = await mkdtemp(join(tmpdir(), "gherkinlint-cli-"));
    directories.push(directory);
    await writeFile(join(directory, "a.feature"), "Feature: Example\n");
    await writeFile(join(directory, "gherkin-refine.config.json"), JSON.stringify({ overrides: [{ files: "absent/**", rules }] }));
    for (const args of [["a.feature"], ["--print-config", "a.feature"]]) {
      const run = spawnSync(process.execPath, [cliPath, ...args], { cwd: directory, encoding: "utf8" });
      expect(run.status).toBe(2);
      expect(run.stdout).toBe("");
      expect(run.stderr).toContain(message);
    }
  });

  it("prints the same override that linting applies to an explicitly named ignored file", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gherkinlint-cli-"));
    directories.push(directory);
    await writeFile(join(directory, "a.feature"), "Feature: Example\n  Scenario: Test\n    Given one\n    When two\n");
    await writeFile(join(directory, "gherkin-refine.config.json"), JSON.stringify({
      rules: { "scenario-size": ["error", { maxSteps: 10 }] },
      overrides: [{ files: "a.feature", ignores: ["a.feature"], rules: { "scenario-size": ["warn", { maxSteps: 1 }] } }]
    }));
    const printed = spawnSync(process.execPath, [cliPath, "--print-config", "a.feature"], { cwd: directory, encoding: "utf8" });
    expect(printed.status).toBe(0);
    const config = JSON.parse(printed.stdout);
    expect(config.ignored).toBe(true);
    expect(config.rules["scenario-size"]).toEqual(["warn", { maxSteps: 1 }]);

    const linted = spawnSync(process.execPath, [cliPath, "a.feature", "--format", "json"], { cwd: directory, encoding: "utf8" });
    expect(linted.status).toBe(0);
    expect(JSON.parse(linted.stdout).results[0].diagnostics).toMatchObject([{ ruleId: "scenario-size", severity: "warn" }]);
  });

  it("accepts gherkin-lint flags and warns about legacy rules it cannot check", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gherkinlint-legacy-"));
    directories.push(directory);
    await mkdir(join(directory, "features"));
    await writeFile(join(directory, ".gherkin-lintrc"), JSON.stringify({ "no-trailing-spaces": "on", "custom-team-rule": "on" }));
    await writeFile(join(directory, "features", "a.feature"), "Feature: A \n");
    await writeFile(join(directory, "features", "b.feature"), "Feature: B\n");

    const run = spawnSync(process.execPath, [cliPath, "-f", "json", "-i", "features/a.feature", "--rulesdir", "features", "-r", "/missing"], { cwd: directory, encoding: "utf8" });
    expect(run.status).toBe(0);
    expect(run.stderr).toBe('warning: .gherkin-lintrc rules not fully checked: custom-team-rule. Run "gherkin-refine migrate --dry-run" for details.\n');
    expect(JSON.parse(run.stdout).results.map((item: { filePath: string }) => item.filePath)).toEqual(["features/b.feature"]);

    await writeFile(join(directory, "features", "custom-rule.js"), "module.exports = {};\n");
    const custom = spawnSync(process.execPath, [cliPath, "--rulesdir", "features"], { cwd: directory, encoding: "utf8" });
    expect(custom.status).toBe(2);
    expect(custom.stderr).toContain("Custom gherkin-lint rules in features are not supported.");
  });

  it("uses exit code 2 for invalid arguments and 0 for help", () => {
    const invalid = spawnSync(process.execPath, [cliPath, "--bogus"], { encoding: "utf8" });
    expect(invalid.status).toBe(2);
    expect(invalid.stderr).toContain("unknown option");

    const help = spawnSync(process.execPath, [cliPath, "--help"], { encoding: "utf8" });
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("Usage:");
  });

  it("fails warning-only output when the max warning threshold is exceeded", async () => {
    const directory = await mkdtemp(join(tmpdir(), "gherkinlint-warning-"));
    directories.push(directory);
    const configPath = join(directory, "config.json");
    const featurePath = join(directory, "one.feature");
    await writeFile(configPath, JSON.stringify({ extends: [], rules: { "scenario-size": ["warn", { maxSteps: 1 }] } }));
    await writeFile(featurePath, "Feature: F\n  Scenario: S\n    Given one\n    When two\n");
    const run = spawnSync(process.execPath, [cliPath, featurePath, "--config", configPath, "--max-warnings", "0", "--format", "json"], {
      cwd: directory,
      encoding: "utf8"
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toBe("");
    expect(JSON.parse(run.stdout).summary.warnings).toBe(1);
  });
});
