---
title: 接入外部翻译服务
description: 通过 adapter 拉取远程译文落盘，或通过 transformLocale 在构建输出前覆盖生产产物
---

如果你的团队有独立的翻译后台、CMS 或词条平台，可以根据需求选择下面两种方式接入：

## 方式一：构建/扫描时拉取缺译并落盘（`adapter`）

适合把公司翻译平台当作译文来源，拉回本地 `i18n/locales/<locale>.json` 并随 Git 版本管理：

```ts title="ai-i18n.config.ts"
import { defineConfig } from '@ai-i18n/vite/config';

export default defineConfig({
  sourceLang: 'zh-CN',
  locales: [
    { value: 'zh-CN', label: '中文' },
    { value: 'en-US', label: 'English' },
  ],
  async adapter(catalog) {
    const locale = catalog.locales[0]!;
    const res = await fetch(`https://i18n.example.com/api/locales/${locale}`);
    const remoteDict = (await res.json()) as Record<string, string>;

    return {
      [locale]: Object.fromEntries(
        catalog.messages.map(({ key }) => [key, remoteDict[key] ?? null]),
      ),
    };
  },
});
```

> `adapter` 返回的值会持久化到 `<locale>.json`，且优先级低于本地人工校准 `<locale>.manual.json`。

## 方式二：构建输出前用线上文案覆盖最终产物（`transformLocale`）

适合“平时用本地 JSON，发版 Build 时以线上运营后台最新文案为准覆盖最终构建产物”，且不改动源码里的 JSON 文件：

```ts title="ai-i18n.config.ts"
import { defineConfig } from '@ai-i18n/vite/config';

export default defineConfig({
  sourceLang: 'zh-CN',
  locales: [
    { value: 'zh-CN', label: '中文' },
    { value: 'en-US', label: 'English' },
  ],
  async transformLocale({ locale, messages }) {
    const res = await fetch(`https://i18n.example.com/api/hotfix/${locale}`);
    if (!res.ok) return messages;
    const overrides = (await res.json()) as Record<string, string>;
    return { ...messages, ...overrides };
  },
});
```

- `transformLocale` 仅在生产 Build 阶段执行，接收的 `messages` 已经完成 `manual` 覆盖合并。
- 返回值直接用于拆包并输出到 `dist/locales/`，不会污染仓库中的 `i18n/locales/*.json`。
- 插件不会在浏览器运行时自动拉取远程译文覆盖本地资源；线上文案更新后重新构建部署即可。
