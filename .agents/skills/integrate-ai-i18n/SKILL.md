---
name: integrate-ai-i18n
description: Integrate ai-i18n into a Vite 8 browser app using Vue 3, React 18+, or vanilla JavaScript/TypeScript. Use for installation, configuration, t() calls, framework setup, build translation adapters, chunk splitting, locale loading states, Review, or migration from older ai-i18n versions.
---

# Integrate ai-i18n

Read the target app's installed `@ai-i18n/vite` (and `@ai-i18n/core`, if present) TypeScript declarations and the reference files linked below before editing; prefer installed types and runtime behavior as the source of truth.

Inspect the app's `package.json`, `vite.config.*`, `ai-i18n.config.*`, `tsconfig*.json`, entries, and current imports. Preserve its package manager, framework plugin order, and existing choices. Target Vite 8+. Select one Vite app and its config; ask only if several targets are equally plausible.

Register one `aiI18n()` plugin in `vite.config.*` and keep one `ai-i18n.config.*` in the app root (include `ai-i18n.config.ts` in `tsconfig.node.json`, or `tsconfig.json` for Vanilla). Default `t('原文')` is global; use `t('原文', { comment: '语境' })` for disambiguation. Do not use file-scoped keys. At runtime, an untranslated commented key may fall back to the matching global translation before source, while Agent checks and build gates still report it as missing.

`i18n/locales/` stores two flat `key -> string` JSON files per target locale: `<locale>.json` (base translations and filter baseline) and `<locale>.manual.json` (highest-priority manual calibration). Build merges `manual` over base into a single production output under `dist/locales/` and splits chunks automatically or via `splitChunk`. Read [configuration and migration](references/configuration.md) before changing storage, hooks, or defaults, and [framework, authoring, ESLint, and Vitest setup](references/frameworks.md) for Vanilla, Vue 3, React 18+, HTML rules, `autoImport`, or test wiring.

Dev transforms runtime calls, generates `dts` (`src/ai-i18n.d.ts`, plus `.vue.d.ts` when Vue `autoImport: true`), and merges `<locale>.json` + `<locale>.manual.json` in memory with instant HMR on JSON edits. Dev does not run full scans, call `adapter`, or split chunks. Use `use-ai-i18n-cli` and its bundled script for Agent translation work.

If interactive Review is requested, read [Review page and protocol](references/review.md) first: the default is installing `@ai-i18n/review` and registering its `aiI18nReview()` beside `aiI18n()`; a custom frontend mounts `@ai-i18n/vite/review-protocol` instead. Never inject an in-page launcher.

Verify relevant Vanilla, Vue, or React calls, language switching, chunk loading state (`getLangLoadState()` object / `useI18n()`), and type/lint/build checks. On first-time integration, run `vite build` or `vite dev` **before** `tsc`/`vue-tsc` so `src/ai-i18n.d.ts` is generated first (CLI `scan` skips `dts`; `@ai-i18n/vite/client` is only a fallback for Vanilla projects with `dts: false`).
