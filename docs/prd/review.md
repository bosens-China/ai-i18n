# 审校包与审校协议

面向维护者：为什么翻译审校从 `@ai-i18n/vite` 内置 UI 拆成公开包与协议层。Agent 接入规范与协议细节见
[Review 参考](../../.agents/skills/integrate-ai-i18n/references/review.md)，包级说明见
[packages/review/README.md](../../packages/review/README.md)。

## 分层

- **契约在 Core**：`@ai-i18n/core` 的 `review-contracts.ts` 定义 `ReviewEntry` / `ReviewSnapshot` /
  `ReviewMutationInput` / `ReviewService`，不依赖 Vite，也不含任何 UI 或语言文案。
- **实现在 Vite 插件**：`@ai-i18n/vite` 通过 `@ai-i18n/vite/review-protocol` 暴露
  `resolveAiI18nReviewService(server)` 与 `createReviewApiMiddleware(service, { base?, origin? })`。
  服务读取当前应用的语言配置、文案索引与 `i18n/locales/*` 目录，写入前用最新内存提取结果校验 key 是否仍活跃。
- **界面在独立包**：`@ai-i18n/review` 只提供 Dev 页面与静态资源托管，通过同一 HTTP 协议读写，
  不 import 服务实现细节。第三方可以不安装它，直接用协议挂载自己的界面或内部工具。

## 协议边界

- 默认前缀 `/__ai-i18n/api`，可配置；`base` 必须是非根同源路径，`origin` 只接受 HTTP(S) 来源。
- `GET /snapshot?locale=…`、`POST /scan[?locale=…]`、`POST /set`、`POST /remove`。
  写操作与扫描都按调用方语言返回快照，避免自定义界面自己补第二次请求。
- 写请求要求同源 `Origin`、`application/json`、请求体 ≤ 64 KiB；失败统一返回
  `{ error: { code, zh, en } }`，`code` 是稳定标识，中英文文案只用于展示。
- 写入已落盘但随后的快照刷新失败时返回 `WRITE_COMMITTED_SNAPSHOT_FAILED`：客户端应重新读取快照，
  不得重试提交（否则会把人工修改覆盖成第二次输入）。

## 产品取舍

- 取消业务页面悬浮入口与基于 DOM 文本反推的定位器：它们要求向业务页面注入脚本、只能定位当前视口，
  且与框架渲染时机竞争，收益低于维护成本。审校收敛为同源独立页面。
- 页面仅提供轻量的主题切换（跟随系统/浅色/深色）与「按文案/按语言」视图切换，不提供界面语言设置面板；界面语言跟随浏览器首选语言，样式克制。
- 「重新扫描」遍历当前应用入口并重建位置索引，只刷新文案集合，不改变运行中的语言与适配器状态。
