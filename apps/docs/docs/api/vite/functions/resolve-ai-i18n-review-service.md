---
title: resolveAiI18nReviewService()
description: 从当前开发服务器取得审校服务实例
---

从 `@ai-i18n/vite/review-protocol` 导入：

```ts
import { resolveAiI18nReviewService } from '@ai-i18n/vite/review-protocol';
```

## 签名

```ts
function resolveAiI18nReviewService(server: ViteDevServer): ReviewService;
```

返回当前开发服务器的审校服务：它读取 `aiI18n()` 的语言配置、文案索引与 `i18n/locales/` 目录，写入前还会校验该 key 仍处于活跃文案中。同一服务器的多次调用返回同一个实例。

`ReviewService` 的接口定义见 [`createReviewApiMiddleware()`](/api/vite/functions/create-review-api-middleware#签名)。

## 使用约束

- 只能在 Vite 插件的 `configureServer(server)` 中调用，`server` 必须是当前的开发服务器。
- 同一份 Vite 配置必须注册且只能注册一个 `aiI18n()`；零个或多个都会在调用时抛出错误。
- 该服务直接操作开发环境的模块图与语言文件，不要在生产构建或 `vite preview` 中使用。

## 示例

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
      server.middlewares.use(createReviewApiMiddleware(service));
    },
  };
}
```

只需要读取快照、不需要 HTTP 接口时，也可以直接调用 `service.getSnapshot(locale)` 在终端打印审校信息。

## 相关内容

- [`createReviewApiMiddleware()`](/api/vite/functions/create-review-api-middleware)
- [翻译校对](/guide/basic/translation-review)
