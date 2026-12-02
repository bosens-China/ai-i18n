---
title: 自定义校对界面
description: 使用审校服务和 HTTP 接口开发自定义翻译校对界面
---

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
