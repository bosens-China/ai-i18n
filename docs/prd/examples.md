# 集成验证示例

## 定位与交互

- `examples/` 下的 Vanilla、React、Vue 示例作为仓库的集成与端到端验证夹具保留，覆盖各框架的真实 Vite 8 构建、Runtime 切换与审校联调，同时以统一 Fieldnotes 轻量博客结构保持可运行演示。
- 桌面与手机均保持正文、语言选择、阅读入口可用；内容自然换行，不依赖横向滚动。
- 业务页面优先展示内容，框架 API 状态与加载错误等演示信息放在辅助区域；Vue 保留 Composition 与纯 Options API 对照。

## 构建与校验

- 本仓库不再发布在线文档或 GitHub Pages 站点；示例在 CI 的 `minimum-node` 任务与本地 `pnpm examples:build` 中作为集成构建验证夹具执行。
- 共享 UnoCSS 配置和样式属于各示例的构建输入，变化时必须使缓存失效。

## 权威入口

- [示例与运行说明](../../examples/README.md)
- [CI 工作流](../../.github/workflows/ci.yml)
