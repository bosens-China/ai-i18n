---
title: 版本选择与升级
description: 选择稳定版或预发布版，理解各包的独立版本与升级方式
---

## 环境要求

需要 **Vite 8+** 与 **Node.js 20.19+（20.x）或 22.12+**（与 Vite 8 最低 Node 要求对齐）。

本指南使用带内置 CLI 的 `@ai-i18n/vite` 3.x。请先确认该版本已在 npm 发布，已有 2.x 项目请按对应版本的文档操作。

## 各包独立升级

五个公开包（`@ai-i18n/vite`、`@ai-i18n/core`、`@ai-i18n/analyzer`、`@ai-i18n/eslint-plugin`、`@ai-i18n/review`）按自身变化独立发版。版本号不同不代表不兼容；只安装应用直接使用的包即可。CLI（`ai-i18n`）随 `@ai-i18n/vite` 一同发布，天然与应用版本保持一致。

## 升级已有项目

1. 查看目标包的 Release Notes，确认不兼容变更与迁移说明。
2. 更新直接依赖并保留锁文件。
3. 运行 `pnpm exec ai-i18n check`、类型检查、lint、测试与完整 Vite Build 完成验证。
