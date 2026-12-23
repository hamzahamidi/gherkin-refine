# Upgrade to Gherkin Refine 2.0

Upgrade the plugin registration and project-rule options in your config, then compare the results against your current 1.x install. The `gherkin-lint` and `gherkinlint` aliases, `.gherkin-lintrc`, `.gherkin-lintignore`, and result schema version `1` remain supported.

## Convert plugin strings to named imports

In 1.x a config could list packages or paths.

```json
{
  "plugins": ["gherkin-refine-plugin-company"],
  "rules": { "company/tag-policy": "error" }
}
```

In 2.0 use a JS or TS config and import each plugin. Choose the namespace used by your existing rule IDs and presets.

```js
import company from "gherkin-refine-plugin-company";

export default {
  plugins: { company },
  rules: { "company/tag-policy": "error" }
};
```

For an ESM package exposing named exports, use `import * as company from "gherkin-refine-plugin-company"`. For a local file, import its relative path from the config file. Run the new config with `--config gherkin-refine.config.mjs` while evaluating it. Remove the JSON config's `plugins` property if other tools still read the file. JSON configs without plugins still work.

In 1.x a dual-export package could load its CommonJS entry. To keep that entry from an ESM config, use Node's CommonJS resolver explicitly.

```js
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const company = require("gherkin-refine-plugin-company");

export default {
  plugins: { company },
  rules: { "company/tag-policy": "error" }
};
```

If your rule IDs used an inferred file namespace or an earlier extension alias, choose one namespace and use it in config, presets, and suppression comments. For example, register a local plugin as `plugins: { "checks.mjs": checks }` to retain `checks.mjs/check`. Two plugins with the same filename can use distinct names. Duplicate qualified IDs now fail configuration validation.

Update programmatic calls to `lintText` and `lintFiles` the same way. `--print-config` reports registered plugins as objects with a `namespace` field. Update scripts that read its former `package` field. Rule execution errors identify the namespace in the rule ID.

## Move project-rule options to the top level

In 1.x the first enabled file supplied options for a project rule. In 2.0 configure options once and use overrides for severity. An override containing project-rule options exits with code `2`, even if the override matches no files.

```js
export default {
  rules: { "no-duplicate-scenario-names": ["error", { scope: "anywhere" }] },
  overrides: [
    {
      files: "legacy/**/*.feature",
      rules: { "no-duplicate-scenario-names": "warn" }
    }
  ]
};
```

If two directories need different project-rule options, evaluate them in separate lint invocations. Each invocation checks duplicates within its own file set.

## Check the upgrade in CI

Install the stable 2.0 release in your test branch.

```sh
npm install --save-dev gherkin-refine@2.0.0
npx gherkin-refine --version
```

Run both versions against the same feature set and compare diagnostics and exit codes. Include the aliases, config inspection, a plugin preset, and an autofix dry run if your pipeline uses them. Pin `gherkin-refine@1.5.0` in CI while you evaluate the upgrade. That release accepts both plugin strings and imported objects, so you can migrate plugin registration before trying 2.0.

See the [plugin guide](plugins.md) and [support policy](https://github.com/hamzahamidi/gherkin-refine/blob/main/SUPPORT.md) for the public contracts.
