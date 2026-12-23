import type { Diagnostic, LintDocument, RuleModule, Severity } from "../types.js";
import { projectRuleOptions } from "../config/settings.js";
import type { EffectiveConfig, LoadedConfig } from "../config/index.js";
import { LintExecutionError, throwIfAborted } from "./errors.js";
import { compareText } from "./ordering.js";

export async function runFileRules(
  document: LintDocument,
  loaded: LoadedConfig,
  settings: ReadonlyMap<string, Readonly<{ severity: Severity; options: unknown }>>,
  signal?: AbortSignal
): Promise<Diagnostic[]> {
  const diagnostics: Diagnostic[] = [];
  for (const [ruleId, rule] of [...loaded.fileRules.entries()].sort(([left], [right]) => compareText(left, right))) {
    throwIfAborted(signal);
    const setting = settings.get(ruleId);
    if (!setting || setting.severity === "off") continue;
    await invokeRule(ruleId, rule, setting, document, diagnostics, signal);
  }
  return diagnostics;
}

export async function runProjectRules(
  documents: readonly LintDocument[],
  loaded: LoadedConfig,
  settingsByPath: ReadonlyMap<string, EffectiveConfig>,
  signal?: AbortSignal
): Promise<Diagnostic[]> {
  const diagnostics: Diagnostic[] = [];
  throwIfAborted(signal);
  if (documents.length === 0) return diagnostics;

  for (const [ruleId, rule] of [...loaded.projectRules.entries()].sort(([left], [right]) => compareText(left, right))) {
    throwIfAborted(signal);
    const enabled = documents.some(({ filePath }) => {
      const setting = settingsByPath.get(filePath)?.rules.get(ruleId);
      return setting !== undefined && setting.severity !== "off";
    });
    if (!enabled) continue;

    const context = {
      documents,
      options: projectRuleOptions(loaded.config, ruleId) ?? rule.meta.defaultOptions ?? {},
      signal: signal ?? new AbortController().signal,
      report(input: Diagnostic) {
        const fileSetting = settingsByPath.get(input.filePath)?.rules.get(ruleId);
        if (!fileSetting || fileSetting.severity === "off") return;
        const { fix, ...withoutFix } = input;
        diagnostics.push({ ...withoutFix, ruleId, severity: fileSetting.severity });
      }
    };

    try {
      await rule.run(context);
    } catch (error) {
      throw ruleFailure(error, `Project rule ${ruleId}`, pluginFor(ruleId));
    }
  }
  return diagnostics;
}

async function invokeRule(
  ruleId: string,
  rule: RuleModule<unknown>,
  setting: Readonly<{ severity: Severity; options: unknown }>,
  document: LintDocument,
  diagnostics: Diagnostic[],
  signal: AbortSignal | undefined
): Promise<void> {
  const context = {
    document,
    options: setting.options ?? rule.meta.defaultOptions ?? {},
    signal: signal ?? new AbortController().signal,
    report(input: Omit<Diagnostic, "filePath" | "ruleId" | "severity">) {
      diagnostics.push({ ...input, filePath: document.filePath, ruleId, severity: setting.severity as Exclude<Severity, "off"> });
    }
  };

  try {
    await rule.run(context);
  } catch (error) {
    throw ruleFailure(error, `Rule ${ruleId}`, pluginFor(ruleId), ` for ${document.filePath}`);
  }
}

function pluginFor(ruleId: string): string {
  return ruleId.includes("/") ? ruleId.slice(0, ruleId.indexOf("/")) : "core";
}

function ruleFailure(error: unknown, subject: string, plugin: string, fileContext = ""): LintExecutionError {
  const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return new LintExecutionError(`${subject} from ${plugin} failed${fileContext}: ${reason}`, { cause: error });
}
