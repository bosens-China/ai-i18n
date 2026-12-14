# ai-i18n

[English](./README.md) · [MIT License](./LICENSE)

面向 Vite 8+ 浏览器应用的 AI-Agent-first 国际化工具集（支持 Vanilla、Vue 3、React 18+，要求 Node.js `20.19+` 或 `22.12+`）。

提取源码中显式的 `t()` 文案，用两份扁平 JSON 管理基础译文与人工校准（`i18n/locales/<locale>.json` + `<locale>.manual.json`），生产构建自动按需拆包；接入、扫描、补译与质检均可通过内置 Agent Skill 交给 AI Agent 完成。

## 安装

```bash
# 1. 安装 Vite 插件（以及可选的 ESLint / Dev 审校包）
pnpm add -D @ai-i18n/vite
pnpm add -D @ai-i18n/eslint-plugin @ai-i18n/review

# 2. 安装官方 Agent Skill（支持 Codex、Claude Code、Cursor 等）
npx skills add bosens-China/ai-i18n
```

## 直接交给 AI Agent

**接入现有 Vite 应用**（使用 [`integrate-ai-i18n`](./.agents/skills/integrate-ai-i18n/SKILL.md)）：

```text
使用 integrate-ai-i18n 为当前 Vite 应用接入 ai-i18n。
源码语言是 zh-CN，需要支持 en-US；保留现有框架插件和配置，完成后验证构建。
```

**扫描并补齐缺译**（使用 [`use-ai-i18n-cli`](./.agents/skills/use-ai-i18n-cli/SKILL.md)）：

```text
使用 use-ai-i18n-cli 扫描当前应用，补齐缺失的 en-US 基础译文。
保留已有译文、人工校准和占位符，完成后运行 check 并告诉我修改了哪些文件。
```

**按需启用 ESLint 或本地审校页**：

```text
为当前应用接入 @ai-i18n/eslint-plugin 做静态检查，并配置 @ai-i18n/review 在 Dev 中审校译文。
```

## 入口索引

- **Agent Skill（权威操作规范）**：[`integrate-ai-i18n`](./.agents/skills/integrate-ai-i18n/SKILL.md)（接入、配置、框架差异、审校） · [`use-ai-i18n-cli`](./.agents/skills/use-ai-i18n-cli/SKILL.md)（扫描、查询、写入、删除、校验）
- **发布包**：[`@ai-i18n/vite`](./packages/vite/README.md) · [`@ai-i18n/core`](./packages/core/README.md) · [`@ai-i18n/analyzer`](./packages/analyzer/README.md) · [`@ai-i18n/eslint-plugin`](./packages/eslint/README.md) · [`@ai-i18n/review`](./packages/review/README.md)
- **集成验证示例**：[`examples/`](./examples/README.md)（Vanilla、Vue 3、React 18+）
- **维护者决策**：[`docs/index.md`](./docs/index.md)
