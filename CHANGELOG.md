# Changelog

## 2.0.0 (2026-12-21)

Registers plugins as imported objects with explicit namespaces. Convert string lists in JS and TS configs or move a JSON config that lists plugins to JS or TS. Config inspection reports plugin namespaces.

Sets project-rule options once at the top level. Overrides can set project-rule severity per file. An override containing project-rule options is a configuration error.

See the [2.0 upgrade guide](docs/upgrade-2.md) for ESM, CommonJS, JSON, project-rule, and CLI migration examples.

## 2.0.0-rc.1 (2026-12-21)

Publishes the first 2.0 candidate under npm's `next` tag for migration testing.

## 1.5.0 (2026-12-21)

Supports explicit names for imported plugins in JS and TS configs.

Starts `--help` and `--version` without loading the lint engine or migration implementation.

Validates unknown rules and invalid rule options in `--print-config`. A lint run loads configuration once and reuses each file's settings through validation, rule execution, and fixes.

Updates the development toolchain to resolve six dependency alerts and separates routine runtime updates from development updates.

## 1.4.10 (2026-12-13)

Updates file discovery to Glob 15 and @cucumber/messages to 35. File discovery results are unchanged. Includes development dependency and CI action updates. The minimum Node.js version remains 22.18.0.

## 1.4.9 (2026-11-23)

Updates Gherkin parsing to @cucumber/gherkin 43, which accepts @cucumber/messages up to 35. Includes development dependency and CI action updates. The minimum Node.js version remains 22.18.0.

## 1.4.8 (2026-11-23)

Updates pattern matching for configuration overrides to Minimatch 11, which replaces regular expressions with a nonrecursive matcher. Includes development dependency and CI action updates. The minimum Node.js version remains 22.18.0.

## 1.4.7 (2026-11-07)

Updates file discovery to Glob 14 and its nonrecursive pattern matcher. Includes development dependency and CI action updates. The minimum Node.js version remains 22.18.0.

## 1.4.6 (2026-10-24)

Reduces configuration analysis complexity by extracting plugin registry setup and rule validation into focused helpers. Configuration behavior is unchanged.

## 1.4.5 (2026-10-24)

Updates the npm README to report coverage through SonarQube Cloud instead of Codecov. CLI and library behavior are unchanged.

## 1.4.4 (2026-10-24)

Updates Vitest and coverage tooling to 5.0.4. Includes CI and development dependency maintenance. CLI and library behavior are unchanged.

## 1.4.3 (2026-10-16)

Updates Commander to 15.0.0. Release artifacts include verifiable SLSA provenance alongside the Sigstore signature bundle. CLI and library compatibility remain unchanged.

## 1.4.2 (2026-10-16)

Updates the npm README with quality badges and instructions for verifying signed releases. The release workflow signs the package and attaches its Sigstore bundle. Includes CI and development dependency maintenance. CLI and library behavior are unchanged.

## 1.4.1 (2026-10-12)

Adds a support policy that defines the public interface covered by Semantic Versioning, the supported Node.js versions, what happens if maintenance stops and how to return to gherkin-lint. The README links to it. Lint results, configuration handling and the public API are unchanged.

## 1.4.0 (2026-10-12)

Invalid rule options now say what is wrong, such as `maxSteps must be a positive integer`. Rules, including plugin rules, can explain invalid options through an optional `optionsError(options)`. An override that only turns a rule off no longer validates options it does not have.

Plugin resolution follows the package's `exports` for subpaths, including `*` patterns, so files a package does not export no longer load. A `package.json` that cannot be read or parsed stops linting instead of loading a same-named package from a parent directory. Node.js built-in modules are rejected as plugins. Export conditions are read in the order the package declares them, as Node.js does. A plugin loaded from a file path drops the extension from its namespace, as in `max-tags/rule`; the earlier `max-tags.ts/rule` ID keeps working with a deprecation warning, and configuring a rule under both IDs is an error. Two plugins that share a namespace are an error instead of one silently replacing the other's rules.

Project rules can no longer report fixes, which the engine never applied, so `summary.fixable` counts only fixes that `--fix` can use.

## 1.3.5 (2026-10-12)

Simplifies internals with no change in lint results, fixes, configuration handling or the public API. Built-in rules take their option types from their validators, and the functions SonarQube Cloud flagged as complex or unclear are split into named steps.

## 1.3.4 (2026-10-12)

Rejects keys inherited from `Object.prototype`, such as `__proto__` and `toString`, as `file-name` styles. They now fail configuration validation like any other unknown style instead of crashing the rule or reporting a name like `[object Object].feature`. The package ships the rewritten README and the plugin guide's typed rule options and project rule sections.

## 1.3.3 (2026-10-11)

Lints long runs of whitespace or line breaks in linear time. `no-trailing-whitespace`, `new-line-at-eof`, disable directive reasons and the language header lookup took about a minute on a 200,000 character run and now take under half a second, with the same results.

## 1.3.2 (2026-10-10)

Maps gherkin-lint's `no-unused-variables` to both `no-unused-outline-variables` and `no-undefined-outline-variables`. Both rules read placeholders in the Scenario Outline title as well as in steps and step arguments.

## 1.3.1 (2026-10-10)

Points the package homepage to the documentation site, which now publishes `llms.txt` and `llms-full.txt`. Explains that TypeScript configuration needs Node.js 22.18 instead of failing with an import error. Adds a security policy, a contributing guide, and a CI test that compares every gherkin-lint rule against gherkin-lint 4.2.4.

## 1.3.0 (2026-10-10)

Makes gherkin-refine a drop-in replacement for gherkin-lint: installs a `gherkin-lint` command, reads `.gherkin-lintrc` from the working directory, accepts `-f`, `-i` and `-r`, and warns once per run about legacy rules it cannot fully check.

Supports every gherkin-lint 4.2.4 rule. Adds 18 rules under their gherkin-lint names: `indentation`, `new-line-at-eof`, `file-name`, `use-and`, `one-space-between-tags`, `no-unnamed-features`, `no-unnamed-scenarios`, `no-empty-file`, `no-files-without-scenarios`, `no-empty-background`, `no-background-only-scenario`, `no-scenario-outlines-without-examples`, `no-examples-in-scenarios`, `no-partially-commented-tag-lines`, `no-superfluous-tags`, `required-tags`, `no-restricted-patterns`, and `only-one-when`. Adds `no-homogeneous-tags`, which `migrate` maps from gherkin-lint's `no-homogenous-tags`, and a `countOutlineExamples` option on `feature-size`, which covers `max-scenarios-per-file`. The four formatting rules have safe autofixes. `name-length` accepts per-node limits, `no-duplicate-scenario-names` accepts `{ scope: "anywhere" }`, `indentation` can check content inside Rules, and `migrate --strict` fails on a lossy migration. Fixes gherkin-lint issues #159, #170, #231, #257, and #345.

## 1.1.0 (2026-10-09)

Adds the `allowed-tags` and `no-restricted-tags` rules and reads `.gherkin-lintignore` from the working directory. Brings `migrate` output closer to gherkin-lint results: the generated configuration disables the recommended preset, maps Background limits to `background-size`, and uses gherkin-lint defaults for size limits.

## 1.0.6 (2026-10-08)

Allows selective suppression directives to reenable a rule after a blanket disable.

## 1.0.5 (2026-10-08)

Rejects autofix results that produce invalid Gherkin before any file is written.

## 1.0.4 (2026-10-08)

Keeps whitespace checks active after Doc Strings with delimiter suffixes.

## 1.0.3 (2026-10-08)

Updates package links to the renamed GitHub repository and documents a GitHub Actions quickstart.

## 1.0.2 (2026-10-08)

Uses package metadata as the source of truth for CLI version output.

## 1.0.1 (2026-10-08)

Adds package discovery keywords, npm funding metadata, and CI coverage reporting.

## 1.0.0 (2026-10-08)

Initial stable release of the ESM Gherkin linter, CLI, programmatic API, rule engine, machine output, migration command, and safe local fixes.
