# CLI Contracts & Authorization Boundaries

Invoke the bundled script as:

```bash
node "$SKILL_DIR/scripts/ai-i18n.mjs" <command> [flags...] --json
```

`SKILL_DIR` is the absolute directory of this installed Skill. Run from the app root or a workspace directory containing the app.

- **Strict flag ordering**: `<command>` (`scan`, `list`, `set`, `remove`, `check`, or `prune`) MUST come **first**, before `--config`, `--json`, or any other flag. Passing `--config` before `<command>` fails immediately.

## Target Selection

1. If the user named a target, pass `--config <file>` after `<command>`, e.g. `scan --config apps/web/ai-i18n.config.ts --json`. Relative paths for `--config` and `--input` resolve from the invocation directory.
2. Without `--config`, the script checks the invocation directory first, then searches subdirectories (skipping hidden directories, `node_modules`, `dist`, `build`, `coverage`, and symbolic links). Priority within a directory is `ts → mts → cts → js → mjs → cjs`.
3. A single discovered config selects the app. Multiple candidates exit with the candidate list — choose from task context or ask the user if unclear. If none is found, run from the app directory or pass `--config`.

The script loads the selected app's installed `@ai-i18n/vite/internal/agent` (contract version `1`) and runs from the config's directory. An explicit `aiI18n({ configFile })` in `vite.config.*` must match the selected config for `scan`.

## Response Envelope

- Success: `{ "ok": true, "command": "<name>", "data": ... }` (exit code `0`).
- Quality gate failure (`check`): `{ "ok": false, "command": "check", "data": { "issues": [...] } }` (exit code `1`).
- Execution / argument / JSON error: `{ "ok": false, "command": "<name>", "error": "..." }` (exit code `1`).

## Commands

### `scan [--no-adapter]`
- Discovers `vite.config.{js,mjs,ts,cjs,mts,cts}` next to `ai-i18n.config.*` and always runs in `serve` / `development` mode (no `--mode` or `--vite-config` flag).
- Traverses Vite entries without emitting `dist/` or `dts`, rebuilds `<git-root>/node_modules/.cache/ai-i18n/<app-hash>.json` (`Record<key, string[]>`), and runs the configured `adapter` unless `--no-adapter` is passed.
- `data`: `{ root, i18n_directory, mode, entries, reused, file_count, message_count, locales: [{ locale, translated, missing }], warnings? }`.
- When inside a Git repo and `i18n/locales/` (or its locale `.json` files) matches `.gitignore`, `warnings` includes a bilingual warning alerting that `i18n/locales/` is source-of-truth and should not be gitignored (also printed to stderr when `--json` is omitted).
- Never modifies `*.manual.json`.

### `list [--locale L] [--missing | --unused] [--search text]`
- Default / `--missing`: lists active keys with `file:line:column` locations, current effective value, and source layer (`data`: `{ entries: [{ locale, key, source, comment?, locations, layer, value }] }`, where `layer` is `'base' | 'manual' | 'missing'` and `value` is `string | null`).
- `--unused` (mutually exclusive with `--missing`; passing both fails with a bilingual error): read-only audit listing keys present in `<locale>.json` and/or `<locale>.manual.json` that are absent from the current `ExtractionIndex` active set (excluding global keys currently serving as runtime fallback for untranslated active `#comment` keys). Returns `{ locale, key, source, comment?, locations: [], layer, layers, value }`, where `layers` is `('base' | 'manual')[]` (e.g. `['base']`, `['manual']`, or `['base', 'manual']`) and `layer` is `'manual'` if present in manual else `'base'`, so Agents know whether `--manual` confirmation is needed before `remove`.
- Copy `key` verbatim (including `#comment` suffixes).
- Behavior notes:
  - `--search` performs a **case-sensitive substring match on `key` only** (not translated values or file locations) and applies to both normal `list` and `list --unused`.
  - When `layer === 'manual'`, `value` shows the manual translation and hides the underlying `base` value.
  - Unlike Review, `list` does not include runtime `fallback` values.
  - When an app has no target locales (e.g. custom `sourceLang` without `locales`), `list` and `check` return empty results without warning.

### `set --locale L (--key K --value V | --input file) [--manual] [--overwrite]`
- Batch input (`--input file` or `--input -` from stdin) accepts `Record<string, string>`.
- Validates the entire batch (active keys in cache index, placeholder consistency) before writing; modifying an existing different value in the target layer requires `--overwrite`.
- `data`: `{ locale, layer, keys }` (`keys` lists only actually changed entries).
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

### `check [--locale L]`
- Checks missing active translations and placeholder mismatches across target locales, plus whether `i18n/locales/` is ignored by `.gitignore`.
- `data`: `{ issues: [{ locale, key, kind, layer? }], warnings? }`, where `kind` is `'missing' | 'placeholder'`. Non-empty `warnings` alerts that `i18n/locales/` is source-of-truth and should not be gitignored (also printed to stderr when `--json` is omitted).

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
