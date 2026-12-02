---
title: 环境要求与升级
description: 了解环境要求与已有项目的升级步骤
---

## 环境要求

需要 **Vite 8+** 与 **Node.js 20.19+（20.x）或 22.12+**（与 Vite 8 最低 Node 要求对齐）。

安装命令默认使用 npm 的最新稳定版。已有项目升级前，请阅读对应版本的 Release Notes。

## 各包独立升级

五个公开包（`@ai-i18n/vite`、`@ai-i18n/core`、`@ai-i18n/analyzer`、`@ai-i18n/eslint-plugin`、`@ai-i18n/review`）按自身变化独立发版。版本号不同不代表不兼容；只安装应用直接使用的包即可。CLI（`ai-i18n`）随 `@ai-i18n/vite` 一同发布，天然与应用版本保持一致。

## 升级已有项目

1. 查看目标包的 Release Notes，确认不兼容变更与迁移说明。
2. 更新直接依赖并保留锁文件。
3. 运行 `pnpm exec ai-i18n check`、类型检查、lint、测试与完整 Vite Build 完成验证。
