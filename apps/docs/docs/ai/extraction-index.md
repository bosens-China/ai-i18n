---
title: 本地提取索引
description: 了解纯 JSON 提取缓存的用途与可重建边界
---

ai-i18n 在仓库根的 `node_modules/.cache/ai-i18n/<app-hash>.json` 中保存当前工作树的提取索引，每个 Vite 应用各自一个独立 JSON 文件，不需要数据库或额外运行依赖。

索引只记录源码中活动的文案位置映射（`key -> ["relativePath:line:column"]`），用于 CLI 定位、缺译追踪和构建拆包，不保存译文内容。执行 `vite build` 或 `ai-i18n scan` 会自动重建该文件；无需提交到 Git，删除后再次扫描即可恢复。
