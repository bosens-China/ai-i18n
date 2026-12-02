---
title: AiI18nOptions
description: ai-i18n.config.ts 的配置字段
---

```ts
import type { AiI18nOptions } from '@ai-i18n/vite';

interface AiI18nOptions {
  sourceLang?: string;
  defaultLang?: string;
  locales?: readonly { value: string; label: string }[];
  adapter?: TranslationAdapter;
  splitChunk?:
    | false
    | ((ctx: {
        key: string;
        files: readonly string[];
        value: string;
      }) => string);
  transformLocale?: (ctx: {
    locale: string;
    messages: Record<string, string>;
  }) => Record<string, string> | Promise<Record<string, string>>;
  framework?: 'vanilla' | 'vue' | 'react';
  autoImport?: boolean;
  dts?: string | false;
  persist?: boolean | { key: string };
  loading?: { preload?: readonly string[]; prefetch?: readonly string[] };
  failOnMissingTranslations?: boolean;
  directory?: string;
  diagnostics?: AiI18nDiagnosticsOptions;
  html?: boolean | HtmlExtractorOptions;
}
```

- `sourceLang` 默认 `'zh-CN'`；`locales` 默认 `[{ value: 'zh-CN', label: '中文' }, { value: 'en-US', label: 'English' }]`（自定义 `sourceLang` 且省略 `locales` 时回退为仅含 `sourceLang`）。
- `defaultLang` 默认继承 `sourceLang`；`persist` 默认 `true`（键名 `'ai-i18n:lang'`）。
- `adapter` 仅接收缺译清单，返回结果持久化写入 `i18n/locales/<locale>.json`，详见[异步翻译适配器](/ai/ai-translation)。
- `splitChunk` 控制生产构建拆包路径，默认自动区分共享 `common` 与异步模块包；`transformLocale` 可在合并人工校准后、输出 `dist/locales/` 前对最终译文做改写。
- `framework` 默认自动推断；`autoImport` 默认 `false`；`dts` 默认 `'src/ai-i18n.d.ts'`；`directory` 默认 `'i18n'`；`html` 默认 `true`；`failOnMissingTranslations` 默认 `false`。
- `diagnostics.buildSummary` 默认 `true`；需要阶段耗时分析时通过环境变量 `DEBUG=ai-i18n` 启用。
