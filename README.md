<p align="center"><img src="./apps/docs/docs/public/logo.svg" alt="ai-i18n logo" height="160" /></p>

<h1 align="center">ai-i18n</h1>

<p align="center">Lightweight source-text localization for Vite 8 browser applications.</p>

<p align="center"><a href="./README.zh-CN.md">简体中文</a> · <a href="https://bosens-china.github.io/ai-i18n/">Documentation</a> · <a href="./LICENSE">MIT License</a></p>

ai-i18n extracts explicit `t()` calls during Build or `ai-i18n scan`, stores flat `key -> value` JSON files, and splits production locale chunks automatically or via `splitChunk`. It supports Vanilla, Vue 3, and React 18+ on Vite 8+ and Node.js **20.19+（20.x）或 22.12+**.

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

export default defineConfig({ plugins: [aiI18n()] });
```

```ts
import { t } from 'virtual:ai-i18n';

t('保存'); // global key
t('保存', { comment: 'button' }); // disambiguated key: 保存#button
```

- **Two flat JSON files**: `i18n/locales/<locale>.json` (base translations / filter baseline) and `i18n/locales/<locale>.manual.json` (highest-priority manual calibration).
- **Fast Dev**: merges both JSON files in memory with instant HMR on edits; no full scans, adapter calls, or chunk splitting in Dev.
- **Production splitting**: merges manual over base into `dist/locales/` with automatic or custom `splitChunk` and zero-boilerplate lazy loading.
- **Built-in CLI**: run `ai-i18n scan | list | set | remove | check` (with `--json`) for developers, CI, and AI Agent Skills.
- **Optional review page**: add `@ai-i18n/review` to browse messages by source file and edit base or manual translations in Dev.

See the [getting started guide](https://bosens-china.github.io/ai-i18n/guide/getting-started/vanilla) and [file layout](https://bosens-china.github.io/ai-i18n/guide/basic/directory).
