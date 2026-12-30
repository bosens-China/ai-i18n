# Framework, Authoring, ESLint, and Vitest Setup

All frameworks target browser-only Vite 8+ ESM apps on Node.js `^20.19.0 || >=22.12.0`. Do not mix framework modes in one Vite build. `aiI18n()` auto-detects `vanilla`, `vue`, or `react` from Vite's resolved plugin list; set `framework` explicitly in `ai-i18n.config.*` only when custom plugins prevent detection.

- **SSR & CJS boundaries**: SSR skips transformation with a one-time warning and returns a source-only stub (under Vitest, the warning directs you to `aiI18nVitest()`). `.cjs` and `.cts` files are not scanned or transformed.

## Minimal Config Skeleton

```ts
// ai-i18n.config.ts (include in tsconfig.node.json, or tsconfig.json for Vanilla)
import { defineConfig } from '@ai-i18n/vite/config';

export default defineConfig({
  sourceLang: 'zh-CN',
  locales: [
    { value: 'zh-CN', label: '中文' },
    { value: 'en-US', label: 'English' },
  ],
});
```

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import { aiI18n } from '@ai-i18n/vite';

export default defineConfig({
  plugins: [aiI18n() /* keep existing vue() / react() plugins */],
});
```

## Runtime Patterns by Framework

Across all frameworks, `setLang(locale)` returns `Promise<void>`: concurrent calls are **last-request-wins**, and on load failure the Promise rejects while keeping the previous `currentLang` and setting `getLangLoadState()` to `{ status: 'error', targetLang, error }`.

### Vanilla
- Import `{ t, getLang, getLangs, setLang, getLangLoadState, subscribe }` from `'virtual:ai-i18n'`.
- Re-render DOM inside `subscribe(render)` and call the returned unsubscribe function on teardown. Read `getLangLoadState().status` / `.targetLang` / `.error` for loading UI.
- Do not cache `t('...')` at module top level (`export const label = t('保存')` freezes); wrap in a getter (`() => t('保存')`).

### Vue 3
- Keep `@vitejs/plugin-vue` (and `@vitejs/plugin-vue-jsx` if using Vue JSX/TSX).
- `<script setup>`: call `t()` directly in `<template>`, `computed`, or render functions. Use:
  ```ts
  const { currentLang, langs, isLangLoading, langLoadState, langLoadError, setLang } = useI18n();
  ```
- Use `tRef(...)` for pre-declared reactive strings or static message trees (never call `tRef()` inside `<template>`). `tRef` automatically `unref()`s reactive refs inside template interpolations (e.g. `` tRef`共 ${countRef} 项` ``).
- Pure Options API: spread `...i18nComputed()` into `computed`, use `tComputed('...')` for reactive computed messages, and expose explicitly imported `t` via `methods: { t }` when `autoImport: false`. When `autoImport: true`, omit both the `t` import and `methods: { t }`. Never use `this.t()`, `this.$t()`, mixins, or `globalProperties`.
- Non-component modules (stores, guards, utils): call top-level runtime APIs (`t`, `setLang`, `getLang`, `subscribe`) on demand.

### React 18+
- Keep the host React Vite plugin (`@vitejs/plugin-react` or SWC variant).
- Inside components, always call `useI18n()` so renders subscribe to locale changes (never rely solely on top-level `t()` or `getLang()` during render, even with React Compiler):
  ```ts
  const { t, currentLang, langs, isLangLoading, langLoadState, langLoadError, setLang } = useI18n();
  ```
- Use top-level runtime APIs only in non-component utilities or event/imperative handlers.

## Authoring Patterns & Real-World Structures

- **Tagged templates**: `` t`你好 ${name}` `` generates key `你好 {{0}}`. Tagged templates **cannot** take `{ comment }` (split or use `t('...', { comment })` if disambiguation is needed). Literal `{{0}}` escapes as `{{=0}}`. Never embed HTML/SVG tags inside translation strings (`ai-i18n/no-embedded-markup`).
- **`defineI18nMessages(...)` macro**: Compile-time macro requiring **no import**. Canonical form: assign directly to a `const` identifier (`const NAME = defineI18nMessages({ ... })` or `export const NAME = defineI18nMessages({ ... })`) with plain objects/arrays of string literals. Do **not** alias, wrap, nest, use `let`, append `as const`, use `export default defineI18nMessages(...)`, or inline `t(defineI18nMessages(...))`:
  ```ts
  // messages.ts — no import required
  export const STATUS_LABELS = defineI18nMessages({
    pending: '待处理',
    done: '已完成',
  });
  // Component — translates the tree reactively
  const labels = tRef(STATUS_LABELS); // Vue, or t(STATUS_LABELS) inside React/Vue render
  ```
- **Module-scope / dynamic app structures** (table columns, route `meta`, form validation rules, status enum maps):
  - **Enums & tables**: persist stable semantic codes in APIs/DB; map them via `defineI18nMessages` + `t(tree)`/`tRef(tree)` or a `computed(() => [...])` / getter `() => t('...')`.
- **Route `meta`, form rules & code-splitting routers**: store getter functions (`title: () => t('用户管理')`, `message: () => t('必填项')`) or `defineI18nMessages` keys resolved at render/validation time. File-based and code-splitting routers (such as TanStack Router and Vue Router split routes) work automatically with lazy chunk activation.
  - **Pitfall**: never evaluate `const title = t('首页')` at module top level, at the top level of Vue `<script setup>`, or inside Options API `data()` — it freezes on the initial locale (`ai-i18n/no-eager-translation`).

## HTML Translation Rules

- Supported in HTML files: standalone `t('...')` or `t('...', { comment: '...' })` inside element text nodes and whitelisted attributes:
  ```html
  <title>t('应用名')</title>
  <meta name="description" content="t('应用简介')" />
  <input placeholder="t('搜索')" aria-label="t('搜索框', { comment: '顶部栏' })" />
  ```
- **Standalone text-node requirement**: mixed text like `<p>Hi t('World')</p>` is ignored (wrap the whole string or isolate the element). Tagged templates (`` t`...` ``) are **not** supported in HTML.
- **Attribute whitelist**: defaults to `['alt', 'aria-label', 'placeholder', 'title', 'content']`, so `<meta name="description" content="t('...')">` works by default. Customize `html.attributes` in `ai-i18n.config.*` only when you need additional attributes (see [configuration.md](configuration.md#key-options--defaults)).
- **Inline `<script type="module">` forbidden for `t()`**: calling `t()`, `useI18n()`, `tRef()`, `tComputed()`, or `defineI18nMessages()` inside an inline HTML `<script type="module">` is not extracted and aborts `scan`. Move calls to an external `.js`/`.ts` module.

## Auto-Import & TypeScript Declarations

- `autoImport` defaults to `false`. When `true`, `@ai-i18n/vite` injects unbound references by mode:
  - `vanilla`: `t`, `setLang`, `getLang`, `getLangs`, `getLangLoadState`, `subscribe`
  - `vue`: Vanilla APIs + `useI18n`, `tRef`, `i18nComputed`, `tComputed`
  - `react`: Vanilla APIs + `useI18n`
- Local bindings and explicit imports always shadow auto-imports.
- `dts` defaults to `'src/ai-i18n.d.ts'` (relative to config directory) and is generated automatically on **both `vite dev` and `vite build`** (skipped only in CLI `scan` mode). On first-time integration, run `vite build` or `vite dev` **before** `tsc`/`vue-tsc` (otherwise `tsc -b && vite build` fails before `dts` exists). Only Vanilla projects that set `dts: false` should add `"@ai-i18n/vite/client"` to `tsconfig.json` `types` as a fallback.
- An adjacent `.vue.d.ts` template type bridge for Volar/`vue-tsc` is emitted **only when `framework === 'vue' && autoImport === true`** (and actively removed when `autoImport: false`).
- Commit generated `.d.ts` files or align `tsconfig.json` includes accordingly, and include `ai-i18n.config.ts` in `tsconfig.node.json` (or `tsconfig.json` for Vanilla).

## ESLint (`@ai-i18n/eslint-plugin`)

Optional devDependency supporting ESLint 9 and 10. All presets are **flat-config arrays** — spread them (`...aiI18n.configs.recommended`) or pass inside ESLint's `defineConfig([...])`:
- `autoImport: false`: `aiI18n.configs.recommended` (Vanilla/React) or `aiI18n.configs.vue` (with `eslint-plugin-vue`).
- `autoImport: true`: `aiI18n.configs['vanilla-auto-import']`, `aiI18n.configs['vue-auto-import']`, or `aiI18n.configs['react-auto-import']`.

```js
// eslint.config.js (Vue + TypeScript example)
import aiI18n from '@ai-i18n/eslint-plugin';
import { defineConfig } from 'eslint/config';
import pluginVue from 'eslint-plugin-vue';
import tseslint from 'typescript-eslint';

export default defineConfig([
  ...aiI18n.configs.vue, // or ...aiI18n.configs['vue-auto-import']
  ...pluginVue.configs['flat/essential'],
  { files: ['**/*.vue'], languageOptions: { parserOptions: { parser: tseslint.parser } } },
]);
```

**7 rules summary** (all presets register `defineI18nMessages` as read-only global):
- `t-static-args` (`error`): enforces statically extractable `t`/`tRef`/`tComputed` arguments.
- `no-embedded-markup` (`warn`): flags HTML/SVG tags inside translated strings.
- `no-eager-translation` (`warn`): catches module-scope, `<script setup>` top-level, or Options `data()` eager calls.
- `no-unsubscribed-t` (`warn`): catches unsubscribed `t()` calls in reactive render paths.
- `no-unsubscribed-runtime-state` (`warn`): catches unsubscribed `getLang()`/`getLangLoadState()` reads in render paths.
- `static-candidate-limit` (`warn`): warns when dynamic branches expand into too many static candidates.
- `no-redundant-auto-import` (`warn`, autofixable, `*-auto-import` presets): removes redundant imports of auto-imported APIs.

For non-standard TypeScript project layouts where path aliases live outside `tsconfig.json`, pass `{ tsconfigPath: './tsconfig.app.json' }` **only** to the 5 static-analysis rules that accept it (`t-static-args`, `no-embedded-markup`, `no-eager-translation`, `no-unsubscribed-t`, `static-candidate-limit`). Do **not** pass `tsconfigPath` to `no-unsubscribed-runtime-state` or `no-redundant-auto-import` (`additionalProperties: false` will fail schema validation):

```js
export default defineConfig([
  ...aiI18n.configs.recommended,
  {
    rules: {
      'ai-i18n/t-static-args': ['error', { tsconfigPath: './tsconfig.app.json' }],
      'ai-i18n/no-embedded-markup': ['warn', { tsconfigPath: './tsconfig.app.json' }],
      'ai-i18n/no-eager-translation': ['warn', { tsconfigPath: './tsconfig.app.json' }],
      'ai-i18n/no-unsubscribed-t': ['warn', { tsconfigPath: './tsconfig.app.json' }],
      'ai-i18n/static-candidate-limit': ['warn', { tsconfigPath: './tsconfig.app.json' }],
    },
  },
]);
```

## Testing (`@ai-i18n/vite/vitest`)

- In `vitest.config.ts`, register `aiI18nVitest()` from `'@ai-i18n/vite/vitest'` alongside the host Vue/React plugin. It supports **zero-argument invocation** and automatically loads `ai-i18n.config.*`, with optional `{ configFile? }` and inline overrides (`{ sourceLang?, defaultLang?, locales?, framework?, persist?, autoImport? }`). When Vitest 4 omits the framework Vite plugin from the resolved plugin list, `aiI18nVitest()` automatically infers `'react'` or `'vue'` from the project's `package.json` dependencies (pass `{ framework }` explicitly only if needed to override).
- **Avoid `mergeConfig(viteConfig, ...)`** accidentally pulling `aiI18n()` into Vitest — use a standalone `vitest.config.ts` or filter out the `ai-i18n` plugin. Never register both `aiI18n()` and `aiI18nVitest()`, and remove manual `vi.mock('virtual:ai-i18n')` or aliases.
- Test runtime runs in memory, never reads or writes `i18n/locales/*.json`, never runs `adapter`, keeps `langLoadState` at `{ status: 'idle', targetLang: null, error: null }`, and returns source strings/trees intact even after `setLang()` (assert contract/re-rendering in unit tests; use real `vite dev` / `vite build` for E2E translation checks).
