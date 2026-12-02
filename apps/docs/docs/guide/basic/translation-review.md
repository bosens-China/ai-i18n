---
title: 翻译校对
description: 在开发服务器中按源码文件校对译文
---

翻译校对页面是可选的开发工具：只在 `vite dev` 生效，不会进入生产构建。不安装它不影响文案提取、CLI 与构建，只在需要图形化校对时启用。

## 安装与启用

```sh
pnpm add -D @ai-i18n/review
```

```ts title="vite.config.ts"
import { defineConfig } from 'vite';
import { aiI18n } from '@ai-i18n/vite';
import { aiI18nReview } from '@ai-i18n/review';

export default defineConfig({ plugins: [aiI18n(), aiI18nReview()] });
```

同一份 Vite 配置里必须注册且只能注册一个 `aiI18n()`。启动开发服务器后，终端会打印页面地址，默认是 `http://localhost:5173/__ai-i18n/`。

## 页面功能

- 左栏按源码文件组织文案，有缺译的文件显示红色计数；「全部文案」可切换到全量视图。
- 右上角语言选择支持「全部语言」：一张卡片里按语言逐行列出译文，可以一次过多个语言，不必反复切换。
- 「按文案 / 按语言」切换列表组织方式：按文案是一条文案一张卡片（多语言同屏），按语言是按语言分组逐段校对。
- 缺译计数按「语言 × 文案」累加：两种语言的同一条文案都缺译时计 2。
- 右上角主题按钮在「跟随系统 / 浅色 / 深色」之间循环，选择会被记住。
- 「基础译文 / 人工校准」决定现在编辑哪一层：**基础译文**写入 `i18n/locales/<locale>.json`，**人工校准**写入 `<locale>.manual.json`，运行时以人工校准为准。编辑基础层时，已被人工校准覆盖的文案会直接显示覆盖值。
- 卡片默认只读：先展示文案 key 与当前译文，缺译的卡片给出「补充译文」入口；点「编辑」就地展开输入框。
- 输入时实时校验模板占位符（如 `{{0}}`），缺失或多出时标红并阻止保存。
- `⌘/Ctrl + S` 保存当前输入框；「重新扫描」按当前 Vite 入口重建文件清单。
- 保存后页面的改动会写入 JSON 文件，正在运行的开发页面通过 HMR 立即显示新译文。

## 选项

| 选项       | 默认值          | 说明                                                         |
| ---------- | --------------- | ------------------------------------------------------------ |
| `base`     | `'/__ai-i18n/'` | 页面与 API 的同源路径前缀，必须是非根路径                    |
| `origin`   | 无              | 经反向代理或 TLS 卸载对外访问时，填浏览器看到的 HTTP(S) 来源 |
| `printUrl` | `true`          | 是否在启动后打印页面地址                                     |

该插件只在开发服务器生效：`vite build` 与 `vite preview` 不包含页面、脚本或接口。

## 用自定义界面替代

不安装官方界面，也可以在自己的 Vite 插件里挂载同一份审校服务：

```ts title="vite.config.ts"
import type { Plugin } from 'vite';
import {
  createReviewApiMiddleware,
  resolveAiI18nReviewService,
} from '@ai-i18n/vite/review-protocol';

function customReview(): Plugin {
  return {
    name: 'custom-review',
    apply: 'serve',
    configureServer(server) {
      const service = resolveAiI18nReviewService(server);
      server.middlewares.use(
        createReviewApiMiddleware(service, { base: '/__ai-i18n/api' }),
      );
    },
  };
}
```

你的页面需要与接口同源，并调用以下接口（默认前缀 `/__ai-i18n/api`）：

| 接口                        | 方法 | 说明                                                                |
| --------------------------- | ---- | ------------------------------------------------------------------- |
| `/snapshot?locale=<locale>` | GET  | 读取指定语言的语言列表、文件与文案快照                              |
| `/scan?locale=<locale>`     | POST | 按当前入口重新扫描，并返回该语言的快照                              |
| `/set`                      | POST | 写入 `{ locale, key, layer, value }`，`layer` 为 `base` 或 `manual` |
| `/remove`                   | POST | 删除 `{ locale, key, layer }`                                       |

写请求必须是同源 `application/json` 请求；两个函数的参数、接口字段与全部错误码见 [`createReviewApiMiddleware()`](/api/vite/functions/create-review-api-middleware)。写盘成功但返回快照失败时，接口返回 `WRITE_COMMITTED_SNAPSHOT_FAILED`：此时修改已保存，重新读取该语言的快照即可，不要重复提交。扫描会重建整个入口图，不要在高频交互中调用。
