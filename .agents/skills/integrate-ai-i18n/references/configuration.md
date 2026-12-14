# Configuration and Migration

Read the target app's installed `@ai-i18n/vite` types before editing. Keep `aiI18n()` once in `vite.config.*` (accepts only `{ configFile? }`) and place business options in a single `ai-i18n.config.*` in the app root using `defineConfig` from `@ai-i18n/vite/config`. Discovery order in a directory is `ts → mts → cts → js → mjs → cjs`. Use `.ts` for a new TypeScript config and preserve the existing supported extension when editing. `directory`, `dts`, and plugin log paths resolve relative to the config file's directory; `root` defaults to the config directory and must match Vite's resolved root; source locations remain relative to Vite root. During Agent translation work, use the target selection documented by `use-ai-i18n-cli`.

## Key Options & Defaults

- `sourceLang`: Defaults to `'zh-CN'`.
- `defaultLang`: Defaults to `sourceLang`.
- `locales`: Array of `{ value, label }` objects. Defaults to `[{ value: 'zh-CN', label: '中文' }, { value: 'en-US', label: 'English' }]` (or `[{ value: sourceLang, label: sourceLang }]` when `sourceLang` is customized without `locales`).
- `persist`: Defaults to `true` (key `'ai-i18n:lang'`). Pass `false` to disable.
- `directory`: Defaults to `'i18n'`.
- `autoImport`: Defaults to `false`.
- `dts`: Defaults to `'src/ai-i18n.d.ts'`; pass `false` to disable.
- `html`: Defaults to `true`.
- `failOnMissingTranslations`: Defaults to `false`.
- `loading`: Optional `{ preload?: readonly string[]; prefetch?: readonly string[] }` for resource hints. Runtime loading animations use `getLangLoadState()` / `useI18n()` (`idle` | `loading` | `error`), which covers both `setLang()` and lazy chunk loading.
- `diagnostics`: Optional `{ buildSummary?: boolean }`. For phase timing, run with `DEBUG=ai-i18n`.

## Extension Hooks

1. `adapter(catalog)`: Runs on Build and Skill scan. Invoked once per target locale that has missing entries (`catalog.locales` contains that locale; `catalog.messages` includes only missing keys). Returned translations are persisted into `<locale>.json`.
2. `splitChunk`: Defaults to automatic splitting (shared `common` chunk + async module chunks). Pass `false` for a single file per locale, or `({ key, files, value }) => string` to control chunk paths emitted as content-hashed `dist/locales/<locale>/<chunk>.<hash>.json`.
3. `transformLocale({ locale, messages })`: Optional Build-only hook executed after merging `manual` over base and before the missing-translation check and `dist/locales/` emission, so returned messages are what `failOnMissingTranslations` and coverage count. Only affects production output; never mutates committed `i18n/locales/*.json`.

Build emits active keys and their global fallbacks. Keep inactive translations on disk when another build entry may still use them. CLI, Review and the adapter serialize changes by locale. Use those entry points when another writer may be active.

## Storage & Cache

- Committed files: `i18n/locales/<locale>.json` (base translations / filter baseline) and `i18n/locales/<locale>.manual.json` (manual calibration, highest priority).
- Local cache: `node_modules/.cache/ai-i18n/<app-hash>.json` (`Record<key, string[]>` of `file:line:column`). Never commit; recreated by Build or Skill scan.
- Minimum Node.js aligns with Vite 8 (`^20.19.0 || >=22.12.0`); `node:sqlite` is no longer required.

## Migration Notes

- Remove legacy `scope: 'file'` calls (replace with `{ comment: '...' }`), `i18n/locales/files/`, and `extracted.sqlite`.
- Remove legacy `diagnostics.performance` and `diagnostics.timing` options.
- Replace MCP server setup with the `use-ai-i18n-cli` Skill and its bundled script.
- Use a version of `@ai-i18n/vite` that exposes the Skill’s required Agent contract; check the installed package before use.
