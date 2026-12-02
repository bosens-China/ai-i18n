---
title: 补齐和确认译文
description: 通过 CLI、翻译适配器或人工校准文件补齐译文
---

缺译时页面显示源码文案。Dev 只读取并内存合并项目中的 JSON 文件，修改 JSON 后页面自动热更新，不会在 Dev 中触发全量扫描或调用翻译服务。

生产构建只输出该构建实际使用的译文和全局兜底译文，暂时不用的条目可以留在 JSON 中。

## 文案身份

```ts
t('保存'); // 全局 key：保存
t('保存', { comment: '按钮' }); // 带语境注解的独立 key：保存#按钮
```

- 所有文案均为全局语义；需要区分一词多义时，通过静态 `comment` 指定语境。
- **运行时回退**：带 `comment` 的文案若尚未翻译，页面运行时会先借用同原文的全局译文兜底，避免界面突兀显示原文；全局也缺译时再显示原文。
- **校验口径**：在 `ai-i18n list --missing`、`ai-i18n check` 和 `failOnMissingTranslations` 中，带 `comment` 但未单独翻译的条目仍算作**缺译**，避免漏翻。

## 补齐译文

选择适合自己的方式：

- [让 AI Agent 补译](/ai/ai-tools)：安装 Skill 后，告诉 Agent 需要补齐的语言。
- [接入翻译服务](/ai/ai-translation)：在构建或扫描时自动请求翻译接口。
- 手动编辑 `i18n/locales/<locale>.json`，或使用[翻译校对](/guide/basic/translation-review)页面。

人工校准文件 `<locale>.manual.json` 的优先级高于基础译文，适合固定关键措辞。
发布前执行生产构建，并按需开启 `failOnMissingTranslations: true`。扫描只覆盖当前配置下入口可达的源码；生产入口不同时，应以实际生产构建为准。
