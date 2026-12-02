---
name: use-ai-i18n-cli
description: Use the ai-i18n CLI bundled with @ai-i18n/vite to scan reachable messages, inspect missing translations, write/remove translations, check quality gates, and remove explicitly identified keys. Use for Agent translation tasks and CI audits.
---

# Use ai-i18n CLI

Read [CLI contracts](references/cli-contracts.md) before invoking commands. Prefer the target app's installed `@ai-i18n/vite` CLI (via `pnpm exec ai-i18n`, `npx ai-i18n`, or matching package manager) and pass `--json` for machine-readable output.

1. Locate the target app's `ai-i18n.config.ts`. Select one Vite app per run; ask the user if multiple apps are equally plausible.
2. Run `ai-i18n scan --json` when the local JSON extraction index is missing or source/configuration changed. This traverses Vite entries without a full Build and updates `node_modules/.cache/ai-i18n/<app-hash>.json`. Dev does not perform full scans.
3. Run `ai-i18n list --locale <locale> --missing --json` (or omit `--missing` for all active keys). Copy returned keys verbatim, including `#comment` suffixes. A commented key is a distinct translation identity; even if runtime falls back to the unqualified global translation, it remains missing in `list` and `check`.
4. With user authorization to translate, write entries via `ai-i18n set`. By default, `set` writes to `i18n/locales/<locale>.json` (base translations). **Never pass `--manual` unless the user explicitly requested writing or overriding manual calibration (`<locale>.manual.json`).** Use `ai-i18n remove` only when deletion is requested.
5. Run `ai-i18n check --json` to verify there are no missing translations, broken placeholders, or invalid JSON files.
6. Delete only keys the user explicitly named. `prune` is unavailable and must not be emulated: a dev-config scan cannot see production-only entries, so "absent from `scan`/`list`" never proves a key is unused. Report suspected unused keys instead of removing them.

If the target app is not integrated yet, use `integrate-ai-i18n` first.
