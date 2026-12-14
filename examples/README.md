# ai-i18n 示例

Vanilla、Vue 和 React 三个示例使用统一的 UnoCSS 轻量博客界面，分别演示各框架与 `@ai-i18n/vite`、`@ai-i18n/review` 和 `@ai-i18n/eslint-plugin` 的集成方式。

## 示例配置总览

| 示例    | 开发端口 | 框架模式  | `autoImport` | `defaultLang` | 语言列表                  | `aiI18nReview` 配置      |
| ------- | -------- | --------- | ------------ | ------------- | ------------------------- | ------------------------ |
| Vanilla | `51881`  | `vanilla` | `false`      | `zh-CN`       | `zh-CN`、`en-US`          | 默认（`printUrl: true`） |
| Vue     | `51882`  | `vue`     | `false`      | `en-US`       | `zh-CN`、`en-US`、`ja-JP` | `{ printUrl: false }`    |
| React   | `51883`  | `react`   | `true`       | `zh-CN`       | `zh-CN`、`en-US`          | `{ printUrl: false }`    |

## 语境注解、译文分层与构建产物

- 首页主按钮与精选文章入口使用 `{ comment }` 区分同文异义文案（如 `t('开始阅读', { comment: '首页主按钮' })`、`t('阅读全文', { comment: '精选文章' })`），生成独立的 `文案#语境` key。
- 译文保存在各自示例的 `i18n/locales/<locale>.json`（基础层）与 `i18n/locales/<locale>.manual.json`（人工校准层，优先级最高）。
- 三个示例均在 `ai-i18n.config.ts` 中启用 `failOnMissingTranslations: true`；运行 `pnpm examples:build` 时，任一目标语言有缺译都会中断构建并汇总报告全部缺译语言及对应 JSON 路径。
- 生产构建会在 `dist/locales/<locale>/<chunk>.<hash>.json` 输出带内容哈希的按需语言包。

## Review 页面开关

`aiI18nReview()` 仅在开发服务器生效，`printUrl` 只控制是否在终端打印审校地址，不会关闭审校页面或 API：

- Vanilla：<http://localhost:51881/__ai-i18n/>（终端打印地址）
- Vue：<http://localhost:51882/__ai-i18n/>（关闭终端打印，服务仍可直接访问）
- React：<http://localhost:51883/__ai-i18n/>（关闭终端打印，服务仍可直接访问）

如需彻底关闭 Review 服务，从对应 `vite.config.ts` 的 `plugins` 中移除 `aiI18nReview()` 即可。

## 运行与调试

从仓库根目录运行：

```sh
pnpm examples:dev      # 先构建工作区包，再并行启动三个开发服务器
pnpm examples:build    # 构建工作区包并验证三个示例的生产构建与缺译门禁
pnpm examples:preview  # 预览已构建的三个示例
```

如需查看插件各阶段耗时与内部调试日志，启动时设置环境变量 `DEBUG=ai-i18n`：

```sh
DEBUG=ai-i18n pnpm --filter @ai-i18n/example-vue build
```
