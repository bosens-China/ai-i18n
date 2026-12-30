# CLI Contracts & Authorization Boundaries

Invoke the bundled script as:

```bash
node "$SKILL_DIR/scripts/ai-i18n.mjs" <command> [flags...] --json
```

`SKILL_DIR` is the absolute directory of this installed Skill. Run from the app root or a workspace directory containing the app.

- **Strict flag ordering**: `<command>` (`scan`, `list`, `set`, `remove`, `check`, or `prune`) MUST come **first**, before `--config`, `--json`, or any other flag. Passing `--config` before `<command>` fails immediately. Pass `--help` or `-h` (optionally with `--json`) to inspect the command/flag schema without loading project code.
- `--json` is parsed strictly as a flag (passing `--json` as the value of `--value` or `--search` does not enable JSON mode).

## Target Selection

1. If the user named a target, pass `--config <file>` after `<command>`, e.g. `scan --config apps/web/ai-i18n.config.ts --json`. Relative paths for `--config` and `--input` resolve from the invocation directory.
2. Without `--config`, the script checks the invocation directory first, then searches subdirectories (skipping hidden directories, `node_modules`, `dist`, `build`, `coverage`, and symbolic links). Priority within a directory is `ts → mts → cts → js → mjs → cjs`.
3. A single discovered config selects the app. Multiple candidates exit with the candidate list — choose from task context or ask the user if unclear. If none is found, run from the app directory or pass `--config`.

The script loads the selected app's installed `@ai-i18n/vite/internal/agent` (contract version `1`) and runs from the config's directory. An explicit `aiI18n({ configFile })` in `vite.config.*` must match the selected config for `scan`.

## Response Envelope

- Success: `{ "ok": true, "command": "<name>", "data": ... }` (exit code `0`).
- Quality gate failure (`check`): `{ "ok": false, "command": "check", "data": { "issues": [...], "index": { "scannedAt": "...", "keyCount": N } } }` (exit code `1`).
- Execution / argument / JSON error: `{ "ok": false, "command": "<name>", "code": "<CODE>", "error": "...", "hint"?: "...", "candidates"?: [...], "errors"?: [...] }` (exit code `1`). Switch on `code` rather than parsing localized text:
  - Common codes: `INVALID_COMMAND`, `INVALID_ARGS`, `CONFIG_NOT_FOUND`, `NO_CONFIG_FOUND`, `MULTIPLE_CONFIGS` (includes `candidates: string[]`), `AGENT_API_UNAVAILABLE`, `INCOMPATIBLE_CONTRACT`, `PRUNE_UNSUPPORTED`, `INDEX_MISSING`, `INDEX_INVALID`, `UNKNOWN_LOCALE`, `MISSING_LOCALE`, `UNKNOWN_KEY`, `PLACEHOLDER_MISMATCH`, `OVERWRITE_REQUIRED`, `BATCH_VALIDATION_FAILED` (includes `errors[]`), `DUPLICATE_JSON_KEY`, `INVALID_JSON`, `WRITE_LOCK_FAILED`, `CLI_ERROR`.

## Commands

### `scan [--no-adapter]`
- Discovers `vite.config.{js,mjs,ts,cjs,mts,cts}` next to `ai-i18n.config.*` and always runs in `serve` / `development` mode (no `--mode` or `--vite-config` flag).
- Traverses Vite entries without emitting `dist/` or `dts`, rebuilds `<git-root>/node_modules/.cache/ai-i18n/<app-hash>.json` (`Record<key, string[]>`), and runs the configured `adapter` unless `--no-adapter` is passed.
- `data`: `{ root, i18n_directory, mode, entries, reused, file_count, message_count, locales: [{ locale, translated, missing }], warnings? }`.
- When inside a Git repo and `i18n/locales/` (or its locale `.json` files) matches `.gitignore`, `warnings` includes a bilingual warning alerting that `i18n/locales/` is source-of-truth and should not be gitignored (also printed to stderr when `--json` is omitted).
- Never modifies `*.manual.json`.

### `list [--locale L] [--missing | --unused] [--layer base|manual] [--search text]`
- Default / `--missing`: lists active keys with `file:line:column` locations, effective value, source layer, and both raw layers (`data`: `{ entries: [{ locale, key, source, comment?, locations, layer, value, baseValue, manualValue }] }`, where `layer` is `'base' | 'manual' | 'missing'` and `value`/`baseValue`/`manualValue` are `string | null`).
- `--layer base` or `--layer manual`: evaluates `layer`, `value`, and `--missing` directly against that single layer (useful for reading a broken `base` value overridden by `manual`).
- `--unused` (mutually exclusive with `--missing`; passing both fails with `INVALID_ARGS`): read-only audit listing keys present in `<locale>.json` and/or `<locale>.manual.json` that are absent from the current `ExtractionIndex` active set (excluding global keys currently serving as runtime fallback for untranslated active `#comment` keys). Returns `{ locale, key, source, comment?, locations: [], layer, layers, value }`, where `layers` is `('base' | 'manual')[]` (e.g. `['base']`, `['manual']`, or `['base', 'manual']`) and `layer` is `'manual'` if present in manual else `'base'`, so Agents know whether `--manual` confirmation is needed before `remove`.
- Copy `key` verbatim (including `#comment` suffixes).
- Behavior notes:
  - `--search` performs a **case-sensitive substring match on `key` only** (not translated values or file locations) and applies to both normal `list` and `list --unused`.
  - When `layer === 'manual'` without `--layer`, `value` shows the manual translation; inspect `baseValue` (or pass `--layer base`) to see the underlying `base` entry.
  - Unlike Review, `list` does not include runtime `fallback` values.
  - When an app has no target locales (e.g. custom `sourceLang` without `locales`), `list` and `check` return empty results without warning.

### `set --locale L (--key K --value V | --input file) [--manual] [--overwrite]`
- Batch input (`--input file` or `--input -` from stdin) accepts `Record<string, string>`.
- Validates the **entire batch** before writing and returns all failing entries in `errors[]` (`UNKNOWN_KEY`, `PLACEHOLDER_MISMATCH` with `source`/`expectedTokens`/`actualTokens`/`actualValue`, `OVERWRITE_REQUIRED` with `existingValue`/`layer`). When multiple distinct error codes occur, top-level `code` is `BATCH_VALIDATION_FAILED`. Modifying an existing different value in the target layer requires `--overwrite`.
- `data`: `{ locale, layer, keys, unchanged }` (`keys` lists only actually changed entries; `unchanged` counts identical skipped values).
- **Authorization rule**: Default target is base (`<locale>.json`). Never pass `--manual` unless the user explicitly asks to write or override manual calibration (`<locale>.manual.json`). Never pass `--overwrite` without explicit instruction.

### `remove --locale L (--key K ... | --input file) [--manual]`
- `--key` is repeatable; batch input (`--input file` or `--input -`) accepts `string[]`.
- `data`: `{ locale, layer, keys }` (`keys` lists only actually deleted entries).
- **No cache index required**: `remove` does NOT load `ExtractionIndex`, accepts inactive/obsolete keys, and silently skips keys absent from the target layer.
- Default target is base (`<locale>.json`); pass `--manual` only when explicitly asked to remove manual calibration entries.

#### Safe Obsolete / Renamed Key Cleanup Workflow (Without `prune`)
When the user explicitly asks to audit or clean up obsolete/renamed keys:
1. Run `list --unused --json` (read-only; respects `--locale` and `--search`) to gather candidate keys present in `i18n/locales/` that are absent from the current dev-config `ExtractionIndex`.
2. Present the candidates (noting whether `layers` includes `'manual'`) and obtain explicit user confirmation for the exact keys to delete — never delete automatically, because production-only entries may not appear in a dev-config scan.
3. For each target locale, run `remove --locale <locale> --key ... --json` (or pipe a JSON `string[]` via `--input -`, copying exact escaped keys including `#comment`, `\#`/`\\`, `{{=0}}`) to delete from the base layer.
4. For any confirmed key whose `layers` includes `'manual'`, obtain explicit authorization for manual calibration before running `remove ... --manual --json`.

### `check [--locale L] [--scan]`
- Checks missing active translations and placeholder mismatches across target locales, plus whether `i18n/locales/` is ignored by `.gitignore`. Pass `--scan` to run a read-only scan (`adapter` disabled) first so the check never passes on a stale index.
- `data`: `{ issues, index: { scannedAt, keyCount }, warnings? }`.
  - `missing` issue: `{ locale, key, kind: 'missing', source, comment?, locations }`.
  - `placeholder` issue: `{ locale, key, layer, kind: 'placeholder', source, comment?, locations, currentValue, expectedTokens, actualTokens }`.
  - Non-empty `warnings` alerts that `i18n/locales/` is source-of-truth and should not be gitignored (also printed to stderr when `--json` is omitted).

#### CLI `check` vs Build `failOnMissingTranslations` & CI Quality Gates

| Aspect | CLI `scan` + `check` | Build `failOnMissingTranslations: true` |
| --- | --- | --- |
| Entry & mode | `serve` / `development` scan graph | Full production `vite build` graph |
| `transformLocale` | Not executed (Build-only) | Executed before missing check & emission |
| Placeholder check | Validates **every key** in both `base` and `manual` JSON files (including inactive keys and broken `base` even when `manual` overrides it) | Validates active merged keys only (skips inactive keys) |

**CI recipes**:
- **Fast CLI audit** (on fresh CI runners where `node_modules/.cache` is empty, always scan first):
  ```bash
  node "$SKILL_DIR/scripts/ai-i18n.mjs" scan --no-adapter --json
  node "$SKILL_DIR/scripts/ai-i18n.mjs" check --json
  ```
- **Production-accurate build gate**: set `failOnMissingTranslations: true` in `ai-i18n.config.*` and run `vite build`.

### `prune`
- Permanently disabled (including `--dry-run`) because a dev-config scan cannot verify all production build options and entries. Exits before loading project code or modifying files.
- Never emulate `prune` by auto-deleting `list --unused` output. Use `list --unused` only as a read-only audit and follow the user-confirmed `remove` cleanup workflow above.

## Error Recovery

| Symptom / Error | Cause & Recovery |
| --- | --- |
| Location index missing / stale | Run `scan --json` before `list` / `set` / `check` (`remove` does not need the index). |
| `Extraction diagnostics during scan` | Extraction warnings abort `scan` without committing the index. Fix the reported non-static `t()` call or syntax issue at `file:line:column`, then retry `scan`. |
| Dynamic `import(expr)` target undetermined | `scan` cannot trace runtime-computed `import(...)`. Replace with static `import` or Vite-resolvable `import.meta.glob`. |
| Inline HTML `<script type="module">` calling `t()` | Inline HTML scripts are not extracted and abort `scan`. Move `t()` / `useI18n()` / `defineI18nMessages()` into an external `.js`/`.ts` module. |
| `DuplicateJsonKeyError` / invalid JSON | Duplicate key or syntax error in `i18n/locales/*.json` or `--input`. Repair/deduplicate the JSON file and retry. |
| `Config root does not match Vite root` | Align `root` in `ai-i18n.config.*` with Vite's resolved `root` (or move the config to Vite root) and pass `aiI18n({ configFile })` in `vite.config.*` if needed. |
| `Vite registered a different ai-i18n config` | Pass `--config` matching `aiI18n({ configFile })` in `vite.config.*`. |
| `File changed during scan` | A source file changed while `scan` was walking the graph. Stop concurrent writers/generators and retry `scan`. |
| Placeholder mismatch | Compare `source` in `list --json`, keep `{{n}}` tokens identical, and retry `set`. |
| Existing value conflict | Confirm with the user before adding `--overwrite` or `--manual`. |
| Write lock unavailable | Wait for the other CLI/Review/adapter writer to finish, retry, and re-read before requesting `--overwrite`. |
| `list --search` misses expected entries | `--search` is case-sensitive on `key` only (not value/path); also remember `layer: "manual"` hides the `base` value. |

- **Dev preview**: Saving `<locale>.json` or `<locale>.manual.json` hot-reloads a running Vite dev server automatically.
