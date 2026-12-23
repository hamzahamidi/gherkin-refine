import type { EffectiveConfig, LoadedConfig } from "./index.js";
import type { RuleSetting, Severity } from "../types.js";
import { ConfigError } from "./errors.js";
import { normalizeRuleSetting, projectRuleOptions } from "./settings.js";

export function validateConfiguration(
  loaded: LoadedConfig,
  file?: { readonly path: string; readonly settings: EffectiveConfig }
): void {
  const entries: ConfiguredRuleEntry[] = [];
  appendConfiguredRules(entries, loaded.config.rules, "configuration");
  for (const override of loaded.config.overrides ?? []) {
    for (const [id, setting] of Object.entries(override.rules ?? {})) {
      const normalized = normalizeRuleSetting(setting);
      if (loaded.projectRules.has(id) && normalized.options !== undefined) {
        throw new ConfigError(`Set options for project rule ${JSON.stringify(id)} in the top-level configuration.`);
      }
      entries.push({ id, setting: normalized, filePath: "configuration override" });
    }
  }
  if (file) validateFileConfiguration(loaded, file.path, file.settings);
  validateRuleEntries(loaded, entries);
}

interface ConfiguredRuleEntry {
  readonly id: string;
  readonly setting: Readonly<{ severity: Severity; options: unknown }>;
  readonly filePath: string;
}

export function validateFileConfiguration(loaded: LoadedConfig, filePath: string, effective: EffectiveConfig): void {
  const entries = Array.from(effective.rules, ([id, setting]) => ({ id, setting, filePath }));
  validateRuleEntries(loaded, entries);
}

function appendConfiguredRules(
  entries: ConfiguredRuleEntry[],
  rules: Readonly<Record<string, RuleSetting>> | undefined,
  filePath: string
): void {
  for (const [id, setting] of Object.entries(rules ?? {})) entries.push({ id, setting: normalizeRuleSetting(setting), filePath });
}

function validateRuleEntries(loaded: LoadedConfig, entries: readonly ConfiguredRuleEntry[]): void {
  for (const { id, setting, filePath } of entries) {
    const module = loaded.fileRules.get(id) ?? loaded.projectRules.get(id);
    if (!module) throw new ConfigError(`Unknown rule ${JSON.stringify(id)} in configuration.`);
    if (setting.severity === "off" && setting.options === undefined) continue;
    const configuredOptions = loaded.projectRules.has(id) ? projectRuleOptions(loaded.config, id) : setting.options;
    const options = configuredOptions ?? module.meta.defaultOptions ?? {};
    if (module.validateOptions && !module.validateOptions(options)) {
      const reason = module.optionsError?.(options);
      const detail = reason ? `: ${reason}` : "";
      throw new ConfigError(`Invalid options for rule ${JSON.stringify(id)} in ${filePath}${detail}.`);
    }
  }
}
