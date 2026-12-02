# CLI Contracts & Authorization Boundaries

Invoke the CLI from the target app root (or pass `--config <file>`, default `ai-i18n.config.ts`) using the workspace package manager, e.g. `pnpm exec ai-i18n <command> --json`.

## Response Envelope

- Success: `{ "ok": true, "command": "<name>", "data": ... }` (exit code `0`).
- Quality gate failure (`check`): `{ "ok": false, "command": "check", "data": { "issues": [...] } }` (exit code `1`).
- Execution / argument / JSON error: `{ "ok": false, "command": "<name>", "error": "..." }` (exit code `1`).

## Commands

### `ai-i18n scan [--no-adapter]`
- Traverses Vite entries, rebuilds `node_modules/.cache/ai-i18n/<app-hash>.json` (`Record<key, string[]>`), and runs the configured `adapter` unless `--no-adapter` is passed.
- `data`: `{ root, i18n_directory, mode, entries, reused, file_count, message_count, locales: [{ locale, translated, missing }] }`.
- Never modifies `*.manual.json`.

### `ai-i18n list [--locale L] [--missing] [--search text]`
- Lists active keys with `file:line:column` locations, current effective value, and source layer.
- `data`: `{ entries: [{ locale, key, source, comment?, locations, layer, value }] }`, where `layer` is `'base' | 'manual' | 'missing'` and `value` is `string | null`.
- Copy `key` verbatim (including `#comment` suffixes).

### `ai-i18n set --locale L (--key K --value V | --input file) [--manual] [--overwrite]`
- Batch input (`--input file` or `--input -` from stdin) accepts `Record<string, string>`.
- Validates the entire batch (known keys, placeholder consistency) before writing; modifying an existing different value in the target layer requires `--overwrite`.
- `data`: `{ locale, layer, keys }` (`keys` lists only actually changed entries).
- **Authorization rule**: Default target is base (`<locale>.json`). Never pass `--manual` unless the user explicitly asks to write or override manual calibration (`<locale>.manual.json`). Never pass `--overwrite` without explicit instruction.

### `ai-i18n remove --locale L (--key K ... | --input file) [--manual]`
- `--key` is repeatable; batch input (`--input file` or `--input -`) accepts `string[]`.
- `data`: `{ locale, layer, keys }`.
- Default target is base (`<locale>.json`); pass `--manual` only when explicitly asked to remove manual calibration entries.

### `ai-i18n check [--locale L]`
- Checks missing translations and placeholder mismatches across target locales.
- `data`: `{ issues: [{ locale, key, kind, layer? }] }`, where `kind` is `'missing' | 'placeholder'`.

### `ai-i18n prune`
- Currently unavailable, including `--dry-run`: the CLI cannot establish every production entry safely. It exits without scanning or modifying data.
- Do not reconstruct it by diffing `scan`/`list` output against the JSON files: a dev-config scan misses production-only entries, so the difference is not proof of disuse. When the user explicitly requests deletion, identify the exact keys and use `remove`; use `--manual` only with explicit authorization for the manual layer.

## Error Recovery

- **Index missing or stale**: Run `ai-i18n scan --json` before `list` / `set` / `check`.
- **Placeholder mismatch**: Check `source` in `list --json`, keep placeholders identical, and retry `set`.
- **Existing value conflict**: Confirm with the user before adding `--overwrite` or `--manual`.
- **Write lock unavailable**: Retry the same command after the other writer finishes. Re-read the translation before deciding whether to request overwrite permission.
- **Dev preview**: Saving `<locale>.json` or `<locale>.manual.json` hot-reloads a running Vite dev server automatically.
