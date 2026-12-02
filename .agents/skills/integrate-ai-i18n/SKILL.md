---
name: integrate-ai-i18n
description: Integrate ai-i18n into a Vite 8 browser app using Vue 3, React 18+, or vanilla JavaScript/TypeScript. Use for installation, configuration, t() calls, framework setup, build translation adapters, chunk splitting, locale loading states, Review, or migration from older ai-i18n versions.
---

# Integrate ai-i18n

Read the public [documentation index](https://bosens-china.github.io/ai-i18n/llms.txt), then the relevant framework and configuration pages. Prefer installed types and behavior when published docs lag.

Inspect the app's `package.json`, `vite.config.*`, `ai-i18n.config.ts`, entries, and current imports. Preserve its package manager, framework plugin order, and existing choices. Target Vite 8+. Select one Vite app and one `ai-i18n.config.ts`; ask only if several targets are equally plausible.

Register one `aiI18n()` plugin in `vite.config.*` (accepts only `{ configFile? }`) and place business options in `ai-i18n.config.ts`. Default `t('原文')` is global; use `t('原文', { comment: '语境' })` for disambiguation. Do not use file-scoped keys. At runtime, an untranslated commented key may fall back to the matching global translation before source, while CLI `list`/`check` and build gates still report it as missing.

`i18n/locales/` stores two flat `key -> string` JSON files per target locale: `<locale>.json` (base translations and filter baseline) and `<locale>.manual.json` (highest-priority manual calibration). Build merges `manual` over base into a single production output under `dist/locales/` and splits chunks automatically or via `splitChunk`. Read [configuration and migration](references/configuration.md) before changing storage, hooks, or defaults.

Dev transforms runtime calls and merges `<locale>.json` + `<locale>.manual.json` in memory with instant HMR on JSON edits. Dev does not run full scans, call `adapter`, or split chunks. Use `use-ai-i18n-cli` (`ai-i18n scan/list/set/check`) for Agent translation work.

If interactive Review is requested, read [Review page and protocol](references/review.md) first: the default is installing `@ai-i18n/review` and registering its `aiI18nReview()` beside `aiI18n()`; a custom frontend mounts `@ai-i18n/vite/review-protocol` instead. Never inject an in-page launcher.

Verify relevant Vanilla, Vue, or React calls, language switching, chunk `loading` state (`getLangLoadState()` / `useI18n()`), and type/lint/build checks.
