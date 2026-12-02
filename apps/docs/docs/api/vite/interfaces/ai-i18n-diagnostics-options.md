---
title: AiI18nDiagnosticsOptions
description: 配置构建文案覆盖率汇总
---

从 `@ai-i18n/vite` 导入：

```ts
import type { AiI18nDiagnosticsOptions } from '@ai-i18n/vite';

interface AiI18nDiagnosticsOptions {
  buildSummary?: boolean;
}
```

- `buildSummary`：默认 `true`，在成功 Build 后输出一行各目标语言的已译/缺译汇总。
- 若需查看提取、合并、分包与输出等阶段耗时，无需配置选项，直接运行 `DEBUG=ai-i18n vite build` 即可在终端输出。
