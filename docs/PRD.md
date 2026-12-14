# ai-i18n 现行产品决策

> 本文记录已确认的跨模块行为与原因。本仓库采用 AI-Agent-first 定位（不再维护独立人类文档站），接入与配置规范以 `.agents/skills/integrate-ai-i18n` 为准，Skill 脚本契约以 `.agents/skills/use-ai-i18n-cli` 为准，最终行为以源码、公开类型与测试为准。

## 平台与范围

- ai-i18n 面向 Vite 8 浏览器项目，支持 Vanilla、Vue 3、React 18+。Node.js 版本范围为 `^20.19.0 || >=22.12.0`；不再使用 `node:sqlite`。
- 五个公开 npm 包为 Core、Analyzer、ESLint、Vite和 Review；已移除专用 OpenAI、SQLite、MCP 包以及 Codex 插件市场体系。版本独立按 SemVer 演进，内部依赖使用精确版本；发布流程见[发布与 CI](release.md)。
- 每个 Vite build 处理其入口可达的本地 ESM 源码，包括 Vite root 外的 workspace 源码；`node_modules` 预构建依赖、CommonJS、SSR 不在提取范围。框架插件按最终模式按需启用。
- 只提取显式 `t()`、tagged template、Vue `tRef()`/`tComputed()`、受支持的静态文案树及 HTML 显式表达式。不会猜测普通文本、JSXText 或业务属性。解析器采用 Yuku，不暴露解析器选择配置。
- 数据库、接口和业务判断保存稳定语义 code；在展示层把有限业务枚举映射为文案，不把译文用作持久业务身份。

## 文案身份与运行时

- 仅保留「全局」与「带静态 `comment` 注解」两级文案身份，不再支持 `scope: 'file'`、`files/` 子目录或文件短哈希 ID。全局 `文案#comment` 是独立 key，`#` 和反斜杠进行转义避免碰撞。
- 运行时遇到带 `comment` 但未单独翻译的文案时，先借用同原文全局译文兜底，再回退原文；但在 CLI `list --missing`、`check` 与 `failOnMissingTranslations` 构建门禁中仍记为缺译。
- 人工校准（`<locale>.manual.json`）始终优先于基础译文（`<locale>.json`）。空字符串有效，`null` 与缺项为缺译。模板占位符必须一致。
- 浏览器 Runtime 维护应用级语言状态。Vue 顶层 `t()` 在响应式执行路径建立依赖，React 组件通过 `useI18n()` 订阅。异步语言切换与进入未加载分包的懒加载模块均驱动 `LangLoadState`（`idle` / `loading` / `error`）；并发语言切换遵守最后一次请求优先。
- `defineI18nMessages()` 是编译期静态集合宏；Vue `tRef()` 和 `tComputed()` 生成随语言 revision 更新的同形计算值。Vitest 使用独立的内存 Runtime（`aiI18nVitest()` 支持无参调用并自动加载 `ai-i18n.config.*`，在 Vitest 4 省略框架 Vite 插件时自动从 `package.json` 回退识别 `react`/`vue`，可选 `{ configFile? }` 与 `{ framework }` 等内联覆盖），不读取项目翻译文件。

## 存储、拆包与执行时机

- 本地提取索引使用每应用独立的纯 JSON 缓存文件 `node_modules/.cache/ai-i18n/<app-hash>.json`（结构 `Record<key, string[]>`，值为 `file:line:column`），不提交 Git、不保存译文、无并发锁；所有 JSON 写入沿用 `atomically` 原子替换。
- 源码目录 `i18n/locales/` 仅保存两份扁平 `key -> string` JSON：`<locale>.json`（基础译文，同时作为下次扫描/构建的过滤基线）与 `<locale>.manual.json`（人工校准，优先级最高，不被自动翻译覆盖）。
- CLI、Review 和自动翻译适配器按语言串行更新两层译文文件，允许本地多个进程同时为不同文案补译。
- Dev 转换当前访问模块、在 `vite dev` 与 `vite build` 中自动生成 `dts`（`src/ai-i18n.d.ts`，且仅在 Vue `autoImport: true` 时生成 `.vue.d.ts`；仅 CLI 扫描模式跳过）、在内存中实时合并两份 JSON 并监听变更即时热更新；Dev 不做全量扫描、不写译文文件、不调适配器、不拆包。新增且缺译的文案在 Dev 显示原文。
- Build 与 Agent Skill 扫描 全量扫描入口并重建本地 JSON 索引。可选 `adapter(catalog)` 仅对存在缺译的目标语言调用（过滤掉基础层与人工层已有译文），结果持久化写回 `<locale>.json`，不修改人工层。
- 生产 Build 将 `manual` 覆盖合并到基础层形成唯一最终译文，经可选 `transformLocale({ locale, messages })` 改写后，只将当前构建使用的文案和全局兜底译文以内容哈希输出到 `dist/locales/<locale>/<chunk>.<hash>.json`。默认自动区分共享 `common` 与异步模块包，支持 `splitChunk: false` 或自定义 `splitChunk({ key, files, value }) => string`；业务代码零侵入按需加载并复用内存缓存。
- `failOnMissingTranslations` 仅在 Build 检查最终活动译文；Build 默认输出一行简洁覆盖率汇总，详细阶段耗时通过 `DEBUG=ai-i18n` 环境变量在终端输出，不暴露 `diagnostics.performance` / `diagnostics.timing` 配置。

## 配置默认值、CLI、Review 与 Skill

- `vite.config.ts` 中 `aiI18n()` 仅接受 `{ configFile? }`，业务配置集中在应用的 `ai-i18n.config.*`。默认值：`sourceLang: 'zh-CN'`、`locales: [{ value: 'zh-CN', label: '中文' }, { value: 'en-US', label: 'English' }]`（自定义 `sourceLang` 且省略 `locales` 时回退为仅含该 `sourceLang`）、`persist: true`（键名 `'ai-i18n:lang'`）、`html.attributes: ['alt', 'aria-label', 'placeholder', 'title', 'content']`（默认支持 `<meta name="description" content="t('...')">`）、`loading` 仅接受 `{ preload?, prefetch? }`。
- Agent CLI 脚本随 `use-ai-i18n-cli` Skill 分发，使用目标应用安装的 `@ai-i18n/vite` 的版本化内部 Agent 接口；Vite npm 包不再发布命令入口。只保证最新 Skill 与配套的最新 Vite 版本协同工作，不提供旧版本兼容或回退。用户通常通过自然语言交给 Agent 操作。脚本提供 `scan`、`list`（含只读 `--unused` 审计，与 `--missing` 互斥）、`set`、`remove`、`check` 子命令并支持 `--config` 与 `--json`；`scan` 与 `check` 会在 `i18n/locales/` 被 `.gitignore` 忽略时输出双语安全警告；`prune` 因无法确定全部生产入口而停用。`set` / `remove` 默认操作基础层，仅显式传 `--manual` 时才操作人工校准层。
- Review 是独立的可选 Dev 包（`@ai-i18n/review`），提供按文件浏览与编辑基础译文和人工校准的页面，保存后通过 Dev 监听更新。Vite 通过 `@ai-i18n/vite/review-protocol` 提供可供自定义界面使用的服务与 HTTP 中间件；不再向业务页面注入悬浮入口或使用 DOM 文本反推定位。协议与取舍见[审校包与审校协议](prd/review.md)。
- `.agents/skills/integrate-ai-i18n` 面向 Agent 接入应用，`.agents/skills/use-ai-i18n-cli` 面向 Agent 扫描、补译与校验。已移除独立人类文档站，根 `README.md` / `README.zh-CN.md` 保持约一屏的简洁人类入口，Skill 主文件保持短小，详细契约放一层 `references/*.md` 且完全自包含。
- 配置文件发现见[配置决策](prd/configuration.md)；示例验证夹具边界见[集成验证示例](prd/examples.md)。
