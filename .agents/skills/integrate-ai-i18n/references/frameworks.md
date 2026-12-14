# Framework, Auto-Import, ESLint, and Vitest Setup

All frameworks use browser-only Vite 8+ apps with Node.js `^20.19.0 || >=22.12.0` (SSR and CommonJS are unsupported). Do not mix framework modes in one Vite build. `aiI18n()` auto-detects `vanilla`, `vue`, or `react` from Vite's resolved plugin list; set `framework` explicitly in `ai-i18n.config.*` only when custom plugins prevent detection.

## Minimal Config Skeleton

```ts
// ai-i18n.config.ts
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

### Vanilla
- Import `{ t, getLang, getLangs, setLang, getLangLoadState, subscribe }` from `'virtual:ai-i18n'`.
- Re-render DOM inside a `subscribe(render)` listener and call the returned unsubscribe function on teardown.
- Do not cache `t('...')` at module top level (`export const label = t('保存')` will not update); wrap in a getter (`() => t('保存')`).

### Vue 3
- Keep `@vitejs/plugin-vue` (and `@vitejs/plugin-vue-jsx` if using Vue JSX/TSX).
- `<script setup>`: call `t()` directly in `<template>`, `computed`, or render functions; use `const { currentLang, langs, isLangLoading, langLoadState, setLang } = useI18n()` for reactive language/loading refs, and `tRef(...)` for pre-declared reactive strings or static message trees (never call `tRef()` inside `<template>`).
- Pure Options API: spread `...i18nComputed()` into `computed`, use `tComputed('...')` for reactive computed messages, and expose explicitly imported `t` via `methods: { t }` when `autoImport: false`. When `autoImport: true`, omit both the `t` import and `methods: { t }`. Never use `this.t()`, `this.$t()`, mixins, or `globalProperties`.
- Non-component modules (stores, guards, utils): call top-level runtime APIs (`t`, `setLang`, `getLang`, `subscribe`) on demand.

### React 18+
- Keep the host React Vite plugin (`@vitejs/plugin-react` or SWC variant).
- Inside components, always call `const { t, currentLang, langs, isLangLoading, langLoadState, setLang } = useI18n()` so renders subscribe to locale changes. Never rely solely on top-level `t()` or `getLang()` during render (even with React Compiler).
- Use top-level runtime APIs only in non-component utilities or event/imperative code.

### Static Message Trees & Disambiguation
- Static extraction supports explicit `t('text')`, tagged `` t`...` ``, `t('text', { comment: 'context' })`, Vue `tRef()` / `tComputed()`, static message trees, `defineI18nMessages(...)` compile-time macro, and explicit HTML expressions.
- Persist stable semantic codes in databases/APIs and map enums to `t()` at display time.

## Auto-Import & TypeScript Declarations

- `autoImport` defaults to `false`. When enabled (`autoImport: true`), `@ai-i18n/vite` injects unbound references by framework mode:
  - `vanilla`: `t`, `setLang`, `getLang`, `getLangs`, `getLangLoadState`, `subscribe`
  - `vue`: Vanilla APIs + `useI18n`, `tRef`, `i18nComputed`, `tComputed`
  - `react`: Vanilla APIs + `useI18n`
- Local bindings and explicit imports always shadow auto-imports.
- `dts` defaults to `'src/ai-i18n.d.ts'` (relative to config directory). Vue mode also emits an adjacent `.vue.d.ts` template type bridge for Volar/`vue-tsc`. Commit generated `.d.ts` files or align `tsconfig.json` includes accordingly.

## ESLint (`@ai-i18n/eslint-plugin`)

- Optional devDependency supporting ESLint 9 and 10; install and add matching flat-config preset:
  - `autoImport: false`: `aiI18n.configs.recommended` (Vanilla/React) or `aiI18n.configs.vue` (after `eslint-plugin-vue` parser setup for `**/*.vue`).
  - `autoImport: true`: `aiI18n.configs['vanilla-auto-import']`, `aiI18n.configs['vue-auto-import']`, or `aiI18n.configs['react-auto-import']`.
- `*-auto-import` presets declare framework globals and enable autofixable `ai-i18n/no-redundant-auto-import` (`warn`). All presets declare read-only `defineI18nMessages`.

## Testing (`@ai-i18n/vite/vitest`)

- In `vitest.config.ts`, register `aiI18nVitest(options)` from `'@ai-i18n/vite/vitest'` alongside the host Vue/React plugin. Never register both `aiI18n()` and `aiI18nVitest()` in the same Vitest config, and remove manual `vi.mock('virtual:ai-i18n')` or aliases.
- `AiI18nVitestOptions` accepts only `{ sourceLang?, defaultLang?, locales?, framework?, persist?, autoImport? }`. Keep `autoImport` matched with `ai-i18n.config.*` (share a common options object if helpful).
- Test runtime runs in memory, never reads or writes `i18n/locales/*.json`, never runs `adapter`, keeps `langLoadState` at `idle`, and returns source strings/trees intact even after `setLang()` (assert contract/re-rendering rather than translated prose; use real `vite dev` / `vite build` for E2E translation checks).
