---
title: 翻译校对
description: 在 Vite Dev 中可视化查看文案并保存人工校准译文
---

校对工作台是可选的 Dev 插件。在现有 Vite 插件列表中注册：

```ts
import { aiI18n } from '@ai-i18n/vite';
import { aiI18nReview } from '@ai-i18n/vite/review';

export default defineConfig({
  plugins: [aiI18n(), aiI18nReview()],
});
```

业务页面右下角会显示入口；也可以打开 Dev 控制台打印的 `/__ai-i18n/` 地址。工作台可查看当前页或全量扫描后的文案、`comment`、源码位置、基础译文与人工校准值。

保存时会写入 `i18n/locales/<locale>.manual.json`，删除只清除对应人工值；由于 Dev 会监听语言 JSON 变更，保存后页面会自动热更新显示最新译文。批量补译建议使用 [CLI 与 AI Agent](/ai/ai-tools)。

`aiI18nReview({ launcher: false })` 隐藏业务页面入口；`printUrl: false` 不打印地址。移除 Review 插件即可关闭入口和服务；它不会进入生产构建。
