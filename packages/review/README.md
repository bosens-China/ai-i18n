# @ai-i18n/review

`@ai-i18n/vite` 的可选翻译审校界面：在 `vite dev` 中提供同源独立页面（默认
`http://localhost:5173/__ai-i18n/`），按源码文件浏览文案、就地编辑基础译文与人工校准，
保存后业务页面热更新。

只在开发服务器中生效：`vite build` 与 `vite preview` 不会包含页面、脚本或接口。

## 安装

```bash
pnpm add -D @ai-i18n/review
```

本包依赖 `@ai-i18n/vite`，安装时会一并装上匹配版本。两者按各自 SemVer 独立发版，
安装前请查看[版本选择与升级](https://bosens-china.github.io/ai-i18n/guide/getting-started/versions)，确认 npm 已上架。

## 注册

```ts
import { defineConfig } from 'vite';
import { aiI18n } from '@ai-i18n/vite';
import { aiI18nReview } from '@ai-i18n/review';

export default defineConfig({
  plugins: [aiI18n(), aiI18nReview()],
});
```

必须在同一个 Vite 配置中注册**且只注册一个** `aiI18n()`，页面从它读取语言列表与文案目录。
启动开发服务器后终端会打印审校地址。

## 选项

| 选项       | 默认值          | 说明                                                              |
| ---------- | --------------- | ----------------------------------------------------------------- |
| `base`     | `'/__ai-i18n/'` | 审校页面与 API 的同源路径前缀，必须是非根路径                     |
| `origin`   | 无              | TLS 卸载或反向代理后对外提供的 HTTP(S) 来源，写入请求按它校验同源 |
| `printUrl` | `true`          | 是否在 Dev 启动后打印完整审校地址                                 |

## 页面能力

- 左栏：按源码文件列出的目录树，有缺译的文件显示红色计数；「全部文案」查看全量。
- 右栏：每条文案一张卡片，默认只读——先看 key，再看当前译文；有缺译时给出「补充译文」。
- 语言可选「全部语言」，一张卡片里逐语言列出译文；顶部「基础译文 / 人工校准」切换当前编辑的层。
- 「按文案 / 按语言」切换列表组织；缺译计数按「语言 × 文案」累加。
- 主题按钮在「跟随系统 / 浅色 / 深色」间循环，默认跟随系统。
- 点「编辑」就地展开输入框，`⌘/Ctrl + S` 保存；清空只移除当前层的值。
- 输入时实时校验模板占位符，缺失或多出时标红并阻止保存；「重新扫描」重建文件清单。
- 带 `#comment` 且缺译时提示运行时借用的全局译文。

## 自定义界面

不安装本包也可以在 Vite 插件里消费同一协议：

```ts
import {
  createReviewApiMiddleware,
  resolveAiI18nReviewService,
} from '@ai-i18n/vite/review-protocol';

export const customReview = {
  name: 'custom-review',
  apply: 'serve' as const,
  configureServer(server) {
    server.middlewares.use(
      createReviewApiMiddleware(resolveAiI18nReviewService(server)),
    );
  },
};
```

协议默认挂在 `/__ai-i18n/api`，提供 `snapshot`、`scan`、`set`、`remove` 四个接口，
写请求必须是同源 `application/json`。接口参数、错误码与失败恢复见
[翻译校对](https://bosens-china.github.io/ai-i18n/guide/basic/translation-review#用自定义界面替代)。
