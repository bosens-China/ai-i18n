# CLI Contracts & Authorization Boundaries

Invoke the bundled script as `node "$SKILL_DIR/scripts/ai-i18n.mjs" <command> --json`, with `SKILL_DIR` set to the absolute directory of this installed Skill. Run from the app root or a workspace directory containing the app.

## Target Selection

1. If the user named a target, pass `--config <file>` with that app's config path, e.g. `--config apps/web/ai-i18n.config.ts`. Relative paths for `--config` and `--input` start at the invocation directory.
2. Without `--config`, prefer a config in the invocation directory. Otherwise look below it, skipping hidden directories, dependencies, generated output, and symbolic links. Within each directory, the priority for `ai-i18n.config.*` is `ts`, `mts`, `cts`, `js`, `mjs`, `cjs`.
3. A single discovered file selects the app. If several directories match, the script exits and lists the candidate paths. Choose a path from the task context, or ask the user if the intended app is unclear. If discovery finds no config, run from the app directory or pass `--config`.

The script resolves the selected app's installed `@ai-i18n/vite/internal/agent` contract version 1 and runs app configuration from the selected config's directory. An explicit `aiI18n({ configFile })` in `vite.config.*` must match the selected config for `scan`. If the Agent interface is unavailable, report the dependency problem and keep the selected target.

## Response Envelope

- Success: `{ "ok": true, "command": "<name>", "data": ... }` (exit code `0`).
- Quality gate failure (`check`): `{ "ok": false, "command": "check", "data": { "issues": [...] } }` (exit code `1`).
- Execution / argument / JSON error: `{ "ok": false, "command": "<name>", "error": "..." }` (exit code `1`).

## Commands

### `scan [--no-adapter]`
- Traverses Vite entries, rebuilds `node_modules/.cache/ai-i18n/<app-hash>.json` (`Record<key, string[]>`), and runs the configured `adapter` unless `--no-adapter` is passed.
- `data`: `{ root, i18n_directory, mode, entries, reused, file_count, message_count, locales: [{ locale, translated, missing }] }`.
- Never modifies `*.manual.json`.

### `list [--locale L] [--missing] [--search text]`
- Lists active keys with `file:line:column` locations, current effective value, and source layer.
- `data`: `{ entries: [{ locale, key, source, comment?, locations, layer, value }] }`, where `layer` is `'base' | 'manual' | 'missing'` and `value` is `string | null`.
- Copy `key` verbatim (including `#comment` suffixes).

### `set --locale L (--key K --value V | --input file) [--manual] [--overwrite]`
- Batch input (`--input file` or `--input -` from stdin) accepts `Record<string, string>`.
- Validates the entire batch (known keys, placeholder consistency) before writing; modifying an existing different value in the target layer requires `--overwrite`.
- `data`: `{ locale, layer, keys }` (`keys` lists only actually changed entries).
- **Authorization rule**: Default target is base (`<locale>.json`). Never pass `--manual` unless the user explicitly asks to write or override manual calibration (`<locale>.manual.json`). Never pass `--overwrite` without explicit instruction.

### `remove --locale L (--key K ... | --input file) [--manual]`
- `--key` is repeatable; batch input (`--input file` or `--input -`) accepts `string[]`.
- `data`: `{ locale, layer, keys }`.
- Default target is base (`<locale>.json`); pass `--manual` only when explicitly asked to remove manual calibration entries.

### `check [--locale L]`
- Checks missing translations and placeholder mismatches across target locales.
- `data`: `{ issues: [{ locale, key, kind, layer? }] }`, where `kind` is `'missing' | 'placeholder'`.

### `prune`
- Currently unavailable, including `--dry-run`: the CLI cannot establish every production entry safely. It exits without scanning or modifying data.
- Do not reconstruct it by diffing `scan`/`list` output against the JSON files: a dev-config scan misses production-only entries, so the difference is not proof of disuse. When the user explicitly requests deletion, identify the exact keys and use `remove`; use `--manual` only with explicit authorization for the manual layer.

## Error Recovery

- **Index missing or stale**: Run the script with `scan --json` before `list` / `set` / `check`.
- **Placeholder mismatch**: Check `source` in `list --json`, keep placeholders identical, and retry `set`.
- **Existing value conflict**: Confirm with the user before adding `--overwrite` or `--manual`.
- **Write lock unavailable**: Retry the same command after the other writer finishes. Re-read the translation before deciding whether to request overwrite permission.
- **Dev preview**: Saving `<locale>.json` or `<locale>.manual.json` hot-reloads a running Vite dev server automatically.
