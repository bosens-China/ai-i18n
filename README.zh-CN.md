<p align="center">
  <img src="./assets/poster.jpg" alt="ai-i18n — 面向 Vite 8+ 的 AI-Agent-first 国际化工具集" width="100%" />
</p>

<h1 align="center">ai-i18n</h1>

<p align="center">
  面向 Vite 8+ 浏览器应用的 AI-Agent-first 国际化工具集。
</p>

<p align="center">
  <a href="./README.md">English</a> ·
  <a href="./.agents/skills/integrate-ai-i18n/SKILL.md">接入 Skill</a> ·
  <a href="./.agents/skills/use-ai-i18n-cli/SKILL.md">CLI Skill</a> ·
  <a href="./docs/PRD.md">产品决策</a> ·
  <a href="./LICENSE">MIT 协议</a>
</p>

## 为什么诞生

传统前端国际化通常需要手动设计抽象 Key（如 `home.header.title`），在业务代码与深层嵌套 JSON 之间来回切换，还要手动维护懒加载路由的语言分包，且人工校对后的译文容易被自动翻译覆盖。

`ai-i18n` 面向 AI 协作时代重新设计了这套流程：直接在源码里用 `t()` 写原文，用两份扁平 JSON 隔离基础译文与人工校准，并把接入、扫描、补译和质检交由内置 Agent Skill 自动完成。

## 核心作用与边界

- **原文即 Key 与语义消歧**：基于 `yuku` 静态分析提取显式 `t()`、模板字符串、静态文案树（`defineI18nMessages`）、Vue `tRef()` / `tComputed()` 和 HTML 显式表达式。同原文可通过 `{ comment }` 单独区分语境，未单独翻译时运行时自动借用全局译文兜底。
- **双层扁平 JSON**：基础译文存放在 `i18n/locales/<locale>.json`，人工校准存放在 `<locale>.manual.json`。人工层优先级始终最高，不会被自动适配器或默认 Agent 写入覆盖。
- **按需拆包与内容 Hash**：Dev 模式内存合并并即时热更新；生产构建自动输出带内容 Hash 的 `dist/locales/<locale>/<chunk>.<hash>.json`，并在路由代码分割（如 TanStack Router、Vue 拆包路由）之后按需激活异步语言包。
- **静态护栏与本地审校**：提供 `@ai-i18n/eslint-plugin` 静态规则检查、`@ai-i18n/review` 本地审校页（及开放 HTTP 协议），以及支持自动识框架的 `aiI18nVitest()` 测试插件。
- **适用边界**：面向 Vite 8+ 浏览器 ESM 应用（Vanilla、Vue 3 和 React 18+，要求 Node.js `20.19+` 或 `22.12+`），不猜测普通文本，也不处理 SSR、CommonJS 和 `node_modules`。

## 快速上手（AI 协作优先）

### 1. 安装依赖与官方 Skill

```bash
# 安装 Vite 插件（以及可选的 ESLint 和 Dev 审校包）
pnpm add -D @ai-i18n/vite
pnpm add -D @ai-i18n/eslint-plugin @ai-i18n/review

# 安装官方 Agent Skill（支持 Codex、Claude Code、Cursor 和 Antigravity 等）
npx skills add bosens-China/ai-i18n
```

### 2. 直接交给 AI Agent

**接入现有 Vite 应用**（[`integrate-ai-i18n`](./.agents/skills/integrate-ai-i18n/SKILL.md)）：

```text
使用 integrate-ai-i18n 为当前 Vite 应用接入 ai-i18n。
源码语言是 zh-CN，需要支持 en-US；保留现有框架插件和配置，完成后验证构建。
```

**扫描并补齐缺译**（[`use-ai-i18n-cli`](./.agents/skills/use-ai-i18n-cli/SKILL.md)）：

```text
使用 use-ai-i18n-cli 扫描当前应用，补齐缺失的 en-US 基础译文。
保留已有译文、人工校准和占位符，完成后运行 check 并告诉我修改了哪些文件。
```

**按需启用 ESLint 或本地审校页**：

```text
为当前应用接入 @ai-i18n/eslint-plugin 做静态检查，并配置 @ai-i18n/review 在 Dev 中审校译文。
```

## 延伸入口

- **Agent Skill（权威操作规范）**：[`integrate-ai-i18n`](./.agents/skills/integrate-ai-i18n/SKILL.md) · [`use-ai-i18n-cli`](./.agents/skills/use-ai-i18n-cli/SKILL.md)
- **发布包**：[`@ai-i18n/vite`](./packages/vite/README.md) · [`@ai-i18n/core`](./packages/core/README.md) · [`@ai-i18n/analyzer`](./packages/analyzer/README.md) · [`@ai-i18n/eslint-plugin`](./packages/eslint/README.md) · [`@ai-i18n/review`](./packages/review/README.md)
- **集成验证示例**：[`examples/`](./examples/README.md)（Vanilla、Vue 3 和 React 18+）
- **产品决策与内部索引**：[`docs/PRD.md`](./docs/PRD.md) · [`docs/index.md`](./docs/index.md)

## 协议

[MIT](./LICENSE)
