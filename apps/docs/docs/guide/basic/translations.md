---
title: 补齐和确认译文
description: 通过 CLI、翻译适配器或人工校准文件补齐译文
---

缺译时页面显示源码文案。Dev 只读取并内存合并项目中的 JSON 文件，修改 JSON 后页面自动热更新，不会在 Dev 中触发全量扫描或调用翻译服务。

生产构建只输出该构建实际使用的译文和全局兜底译文，暂时不用的条目可以留在 JSON 中。同一种语言的 CLI、审校页面和适配器写入会依次完成，以保留各自更新的文案。

## 文案身份

```ts
t('保存'); // 全局 key：保存
t('保存', { comment: '按钮' }); // 带语境注解的独立 key：保存#按钮
```

- 所有文案均为全局语义；需要区分一词多义时，通过静态 `comment` 指定语境。
- **运行时回退**：带 `comment` 的文案若尚未翻译，页面运行时会先借用同原文的全局译文兜底，避免界面突兀显示原文；全局也缺译时再显示原文。
- **校验口径**：在 `ai-i18n list --missing`、`ai-i18n check` 和 `failOnMissingTranslations` 中，带 `comment` 但未单独翻译的条目仍算作**缺译**，避免漏翻。

## 推荐流程

1. 运行 `pnpm exec ai-i18n scan` 全量扫描源码（若配置了 `adapter` 会自动补全缺译到 `<locale>.json`）。
2. 运行 `pnpm exec ai-i18n list --locale en-US --missing` 查看缺译列表，使用 `ai-i18n set` 或让 AI Agent 按需补齐。
3. 需要人工锁定关键措辞时，编辑 `i18n/locales/<locale>.manual.json`、在浏览器里使用[翻译校对](/guide/basic/translation-review)页面，或运行 `ai-i18n set --manual`。
4. 运行 `pnpm exec ai-i18n check` 校验完整性；发布前也可在配置中开启 `failOnMissingTranslations: true`。
