<p align="center"><img src="./apps/docs/docs/public/logo.svg" alt="ai-i18n logo" height="160" /></p>

<h1 align="center">ai-i18n</h1>

<p align="center">面向 Vite 8 浏览器应用的轻量原文国际化插件。</p>

<p align="center"><a href="./README.md">English</a> · <a href="https://bosens-china.github.io/ai-i18n/">文档</a> · <a href="./LICENSE">MIT License</a></p>

ai-i18n 在 Build 或 `ai-i18n scan` 阶段提取源码中的 `t()` 文案，以极简 `key -> value` JSON 管理基础译文与人工校准，并在生产构建时自动或按 `splitChunk` 按需拆包。支持 Vanilla、Vue 3 和 React 18+（要求 Vite 8+、Node.js **20.19+（20.x）或 22.12+**）。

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

t('保存'); // 全局 key
t('保存', { comment: '按钮' }); // 带语境注解的独立 key：保存#按钮
```

- **两份极简 JSON**：`i18n/locales/<locale>.json`（基础译文与过滤基线）+ `i18n/locales/<locale>.manual.json`（人工校准，优先级最高）。
- **轻量 Dev**：内存中实时合并两份 JSON，修改即热更新；Dev 不扫全盘、不调适配器、不拆包。
- **生产拆包**：Build 合并为唯一产物输出到 `dist/locales/`，支持默认拆包与自定义 `splitChunk`，业务代码零侵入按需加载。
- **内置 CLI**：提供 `ai-i18n scan | list | set | remove | check`（支持 `--json`），开发者、CI 与 AI Agent Skill 共用。
- **可选审校页**：安装 `@ai-i18n/review`，在 Dev 中按源码文件浏览文案并编辑基础译文或人工校准。

接入步骤见[快速上手](https://bosens-china.github.io/ai-i18n/guide/getting-started/vanilla)，文件说明见[生成文件与 Git](https://bosens-china.github.io/ai-i18n/guide/basic/directory)。
