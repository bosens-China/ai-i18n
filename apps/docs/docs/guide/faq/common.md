---
title: 通用常见问题
description: 排查版本、扫描、缺译、热更新与耗时诊断
---

## 最低版本是什么？

需要 Vite 8+ 和 Node.js **20.19+（20.x）或 22.12+**。当前面向浏览器端应用，不提供 SSR 按请求翻译。

## 为什么 Dev 没提取完整项目？

Dev 只转换实际请求的页面代码并在内存中合并读取已有 JSON，不做全量扫描、不调用 `adapter`、也不写索引文件。需要全量提取或补译时，运行 `vite build` 或 `pnpm exec ai-i18n scan`。

## 写入翻译或人工校准后，Dev 页面会立刻更新吗？

会。保存 `i18n/locales/<locale>.json` 或 `i18n/locales/<locale>.manual.json` 后，Vite Dev 服务器会自动热更新页面，无需重新构建。

## 带 `comment` 的文案没翻译时，页面为何显示了全局译文？

运行时为避免页面突兀出现未翻译原文，会先借用同原文全局译文兜底；但在 `ai-i18n list --missing`、`ai-i18n check` 与 `failOnMissingTranslations` 中它依然会被标为缺译，确保不会漏翻。

## 是否支持自动导入？

设置 `autoImport: true` 即可，无需安装 `unplugin-auto-import`。框架细节见[自动导入](/guide/basic/auto-import)。

## 如何排查构建或开发耗时？

无需修改配置文件，直接带环境变量运行即可在终端查看分阶段耗时：

```sh
DEBUG=ai-i18n pnpm build
```
