---
name: use-ai-i18n-cli
description: Use the script bundled with this Skill and the target app’s @ai-i18n/vite to scan reachable messages, inspect missing translations, write/remove translations, check quality gates, and remove explicitly identified keys. Use for Agent translation tasks and CI audits.
---

# Use ai-i18n CLI

This Skill and its bundled CLI are for Agent use. Read [CLI contracts](references/cli-contracts.md) for flag ordering, target selection, CI gates, cleanup workflows, and error recovery before running commands.

1. Select one Vite app per run. Use the target the user named, otherwise let the script discover it. If it lists multiple candidates and the intended app is unclear, ask the user before retrying with an explicit `--config` path (placed **after** `<command>`).
2. Run `scan --json` when the local JSON extraction index is missing or source/configuration changed. This traverses Vite entries without a full Build and updates `<git-root>/node_modules/.cache/ai-i18n/<app-hash>.json`. Dev does not perform full scans. Surface any returned `.gitignore` `warnings` immediately: `i18n/locales/` is source-of-truth and must not be gitignored.
3. Run `list --locale <locale> --missing --json` (or omit `--missing` for all active keys; pass `--unused` for a read-only audit of locale keys absent from the current index). Copy returned keys verbatim, including `#comment` suffixes. A commented key is a distinct translation identity; even if runtime falls back to the unqualified global translation, it remains missing in `list` and `check`.
4. With user authorization to translate, write entries via `set`. By default, `set` writes to `i18n/locales/<locale>.json` (base translations). **Never pass `--manual` unless the user explicitly requested writing or overriding manual calibration (`<locale>.manual.json`). Never pass `--overwrite` unless the user explicitly authorized overwriting existing translations.**
5. Run `check --json` (or `check --scan --json` after source edits to refresh the index without invoking `adapter`) to verify there are no missing translations, broken placeholders, invalid JSON files, or `.gitignore` warnings on `i18n/locales/`.
6. Delete only keys the user explicitly named via `remove` (which works without an existing cache index). `prune` is unavailable and must not be emulated: a dev-config scan cannot see production-only entries, so "absent from `scan`/`list`" (`list --unused`) is only a read-only audit signal, never proof a key is unused. Report `list --unused` candidates to the user and ask before calling `remove` (and require explicit `--manual` confirmation when `layers` includes `'manual'`).

If the target app is not integrated yet, use `integrate-ai-i18n` first.
