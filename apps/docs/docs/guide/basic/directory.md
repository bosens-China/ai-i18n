---
title: 生成文件与 Git
description: 了解基础译文、人工校准、生产拆包产物与本地提取索引
---

默认在 `ai-i18n.config.ts` 旁使用 `i18n/`：

```text
i18n/locales/
├── en-US.json          # 基础译文（纯 key→value，记录已翻结果并作为过滤基线）
└── en-US.manual.json   # 人工校准（纯 key→value，优先级最高，不被自动翻译覆盖）
```

- **`<locale>.json`**：保存自动翻译或通过 CLI 写入的基础译文。下次扫描或 Build 时，这里已有的 key 会直接复用，不会重复送给 `adapter`。
- **`<locale>.manual.json`**：保存人工校准译文，优先级始终最高。只有人工编辑、[翻译校对](/guide/basic/translation-review)页面或显式带 `--manual` 的 CLI 命令才会修改它。
- **生产产物（`dist/locales/`）**：Build 时会把 `manual` 覆盖合并到基础译文，生成**唯一一份**最终译文，并按默认拆包策略或自定义 `splitChunk` 输出到 `dist/locales/<locale>/<chunk>.json`。
- **本地提取索引**：位于仓库根 `node_modules/.cache/ai-i18n/<app-hash>.json`，只保存 `key -> ["file:line:column"]` 位置映射，不提交 Git，可随时通过 Build 或 `ai-i18n scan` 重建。

建议将源码、`i18n/locales/*.json`、`i18n/locales/*.manual.json` 与生成的 `src/ai-i18n.d.ts` 一同提交 Git。
