# Configuration and Migration

Read the target app's installed `@ai-i18n/vite` types before editing. Keep `aiI18n()` once in `vite.config.*` (accepts only `{ configFile? }`) and place business options in a single `ai-i18n.config.*` in the app root using `defineConfig` from `@ai-i18n/vite/config`.

- `defineConfig` accepts a plain object or a sync/async factory `({ command, mode }) => config`.
- Discovery order in a directory is `ts → mts → cts → js → mjs → cjs`. Use `.ts` for a new TypeScript config and preserve the existing supported extension when editing.
- Include `ai-i18n.config.ts` in `tsconfig.node.json` (or `tsconfig.json` for Vanilla projects without a separate node tsconfig) so it is type-checked.
- `directory` and `dts` resolve relative to the config file's directory; `root` defaults to the config directory and must match Vite's resolved root; source locations remain relative to Vite root. During Agent translation work, use the target selection documented by `use-ai-i18n-cli`.

## Key Options & Defaults

- `sourceLang`: Defaults to `'zh-CN'`.
- `defaultLang`: Defaults to `sourceLang`.
- `locales`: Array of `{ value, label }` objects. Defaults to `[{ value: 'zh-CN', label: '中文' }, { value: 'en-US', label: 'English' }]` (or `[{ value: sourceLang, label: sourceLang }]` when `sourceLang` is customized without `locales`). Both `sourceLang` and `defaultLang` must match a `value` in `locales`.
- `persist`: `boolean | { key: string }`. Defaults to `true` (`localStorage` key `'ai-i18n:lang'`). Pass `{ key: '<app>:lang' }` when multiple apps share an origin, or `false` to disable.
- `directory`: Defaults to `'i18n'`.
- `autoImport`: Defaults to `false`.
- `dts`: `string | false`. Defaults to `'src/ai-i18n.d.ts'`. Generated automatically on **both `vite dev` and `vite build`** (skipped only in CLI `scan` mode). Pass `false` to disable.
- `html`: `boolean | { attributes?: readonly string[] }`. Defaults to `true` with attribute whitelist `['alt', 'aria-label', 'placeholder', 'title', 'content']`, so `<meta name="description" content="t('...')">` works out of the box. Passing `html: { attributes: [...] }` **replaces** the defaults (does not merge) — e.g. to include `data-tooltip`, pass `html: { attributes: ['alt', 'aria-label', 'placeholder', 'title', 'content', 'data-tooltip'] }`. Attribute names must match `/^[a-z][a-z0-9-]*$/`. See [frameworks.md](frameworks.md#html-translation-rules) for authoring rules.
- `failOnMissingTranslations`: Defaults to `false`. Build-only gate checked on merged active keys **after** `transformLocale` (unlike CLI `check`, which inspects raw JSON layers without `transformLocale`).
- `loading`: Optional `{ preload?: readonly string[]; prefetch?: readonly string[] }` for HTML resource hints.
  - Validation rules: every locale must exist in `locales`; `sourceLang` is forbidden in both `preload` and `prefetch`; when `defaultLang !== sourceLang`, `defaultLang` is auto-added to `preload`, so placing `defaultLang` in `prefetch` or listing any locale in both `preload` and `prefetch` throws at startup.
  - Runtime loading state: `getLangLoadState()` returns an object `{ status: 'idle' | 'loading' | 'error'; targetLang: string | null; error: unknown }` covering both `setLang()` and lazy chunk loading (Vue/React `useI18n()` exposes `langLoadState`, `isLangLoading`, and `langLoadError`).
- `diagnostics`: Optional `{ buildSummary?: boolean }` (`buildSummary` defaults to `true`). For phase timing, run with `DEBUG=ai-i18n`.

## Extension Hooks

1. **`adapter(catalog)`**: Runs on Build and Skill `scan` (unless `--no-adapter`). Invoked once per target locale that has missing entries (`catalog.locales` contains `[locale]`; `catalog.messages` contains only missing keys).
   - Input (`TranslationCatalog`): `{ sourceLang: string; locales: readonly string[]; messages: readonly { key: string; source: string; comment?: string; files: string[] }[] }`.
   - Output (`Promise<TranslationSnapshot | null>`): `Record<locale, Record<key, string | null>> | null`. Returning `null` skips writing. Non-null snapshots are strictly validated: only requested target locales and requested catalog keys are allowed, and every non-null string must preserve identical `{{n}}` template tokens (`null` leaves that key untranslated).
   - Valid strings are persisted into `<locale>.json` (base layer); `<locale>.manual.json` is never modified.
2. **`splitChunk`**: Defaults to automatic splitting (shared `common` chunk + async module chunks).
   - Pass `false` to emit a single `common` file per locale (also omits per-module top-level `await __activateModule(...)` injection).
   - Pass `({ key, files, value }) => string` to return a custom chunk path; each `/`-separated segment must match `/^[\p{L}\p{N}_-][\p{L}\p{N}._-]*$/u`. Emitted as content-hashed `dist/locales/<locale>/<chunk>.<hash>.json`.
3. **`transformLocale({ locale, messages })`**: Optional Build-only hook executed after merging `manual` over base and before the missing-translation check and `dist/locales/` emission, so returned messages are what `failOnMissingTranslations` and coverage count. Only affects production output; never mutates committed `i18n/locales/*.json`.

Build emits active keys and their global fallbacks. Keep inactive translations on disk when another build entry may still use them. CLI, Review, and the adapter serialize changes by locale; use those entry points when another writer may be active.

## Deployment, Custom `root`, & Monorepo Boundaries

- **Custom Vite `base`** (`'/'`, `'./'`, `'/app/'`): Works out of the box via relative `new URL(..., import.meta.url)` chunk loading. Deploy `dist/locales/` beside `dist/assets/`.
- **Custom `root` & `configFile`**: When Vite's `root` differs from `ai-i18n.config.*`'s directory, set `root` in `ai-i18n.config.*` to match Vite's resolved root and pass `aiI18n({ configFile })` in `vite.config.*` (`configFile` resolves relative to Vite `root`). Note CLI `scan` only discovers `vite.config.{js,mjs,ts,cjs,mts,cts}` next to `ai-i18n.config.*` and always runs in `serve`/`development` mode.
- **Monorepo & multi-app**: Pure-source workspace packages imported outside Vite `root` ARE extracted; pre-built `node_modules` dependencies are ignored. Never share `directory` across apps, and set distinct `persist: { key: '<app>:lang' }` when multiple apps share an origin.

## Storage & Cache

- Committed files (do **not** gitignore): `i18n/locales/<locale>.json` (base translations / filter baseline) and `i18n/locales/<locale>.manual.json` (manual calibration, highest priority).
- Local cache: `<git-root>/node_modules/.cache/ai-i18n/<app-hash>.json` (or under the app root outside Git), storing `Record<key, string[]>` of `file:line:column`. Never commit; recreated by Build or Skill `scan`.
- Minimum Node.js aligns with Vite 8 (`^20.19.0 || >=22.12.0`); `node:sqlite` is no longer required.

## Migration Notes

- **Actively rejected v2/v3 options** (throw immediately at startup):
  - Inline options in `aiI18n({ ... })`: move all business options to `ai-i18n.config.ts`; `aiI18n()` only accepts `{ configFile? }`.
  - Removed config keys `provider`, `remote`, `translationMemory`, `cleanup`, `cache`: replace with one-shot `adapter` and `i18n/locales/<locale>.manual.json`.
  - Removed config key `review`: register `aiI18nReview()` from `@ai-i18n/review` separately in Vite `plugins`.
- Remove legacy `scope: 'file'` calls (replace with `{ comment: '...' }`), `i18n/locales/files/`, `extracted.sqlite`, and `diagnostics.performance` / `diagnostics.timing`.
- Replace MCP server setup with the `use-ai-i18n-cli` Skill and its bundled script.
- Use a version of `@ai-i18n/vite` that exposes the Skill's required Agent contract (`agentContractVersion === 1`); check the installed package before use.
