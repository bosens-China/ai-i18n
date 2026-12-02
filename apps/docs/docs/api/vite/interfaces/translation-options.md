---
title: TranslationOptions
description: 为静态文案补充翻译语境注解
---

该类型从 `@ai-i18n/vite` 导出，并用于 `virtual:ai-i18n` 的 `t()` 签名：

```ts
import type { TranslationOptions } from '@ai-i18n/vite';

interface TranslationOptions {
  comment?: string;
}
```

`comment` 必须在构建期静态可求值，用于区分相同原文在不同语境下的独立翻译身份（生成 key 为 `原文#comment`）：

```ts
t('保存', { comment: '按钮' });
t('保存', { comment: '文件状态' });
```

带 `comment` 的文案若缺译，运行时会先借用同原文的全局译文兜底，但在 CLI `list --missing`、`check` 和 `failOnMissingTranslations` 中仍报告为缺译。
