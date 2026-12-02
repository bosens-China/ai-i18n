---
title: TranslationAdapter
description: Build 和 CLI scan 时的异步缺译补全接口
---

```ts
type TranslationAdapter = (
  catalog: TranslationCatalog,
) => Promise<TranslationSnapshot | null>;

interface TranslationCatalog {
  sourceLang: string;
  locales: readonly string[];
  messages: readonly {
    key: string;
    source: string;
    comment?: string;
    files: string[];
  }[];
}

type TranslationSnapshot = Readonly<
  Record<string, Readonly<Record<string, string | null>>>
>;
```

每个存在缺译的目标语言会调用一次 `adapter(catalog)`，`catalog.messages` 仅包含当前仍缺失的条目（已过滤 `<locale>.json` 与 `<locale>.manual.json` 中已有的译文）。返回结果经占位符校验后写入 `i18n/locales/<locale>.json`，不会修改人工校准文件。
