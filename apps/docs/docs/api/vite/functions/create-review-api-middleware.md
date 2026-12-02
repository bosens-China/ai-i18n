---
title: createReviewApiMiddleware()
description: 挂载审校 HTTP 接口，供自定义审校界面调用
---

从 `@ai-i18n/vite/review-protocol` 导入（需要 `@ai-i18n/vite`，不需要安装 `@ai-i18n/review`）：

```ts
import {
  createReviewApiMiddleware,
  resolveAiI18nReviewService,
} from '@ai-i18n/vite/review-protocol';
```

## 签名

```ts
function createReviewApiMiddleware(
  service: ReviewService,
  options?: ReviewApiOptions,
): Connect.NextHandleFunction;

interface ReviewApiOptions {
  /** 完整 API 前缀，默认 '/__ai-i18n/api'。 */
  base?: string;
  /** 反向代理对外提供的 HTTP(S) 来源。 */
  origin?: string;
}

interface ReviewService {
  getSnapshot(locale?: string): Promise<ReviewSnapshot>;
  scan(locale?: string): Promise<ReviewSnapshot>;
  set(input: {
    locale: string;
    key: string;
    layer: 'base' | 'manual';
    value: string;
  }): Promise<ReviewSnapshot>;
  remove(input: {
    locale: string;
    key: string;
    layer: 'base' | 'manual';
  }): Promise<ReviewSnapshot>;
}
```

服务实例由 [`resolveAiI18nReviewService()`](/api/vite/functions/resolve-ai-i18n-review-service) 从当前开发服务器取得。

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
      server.middlewares.use(
        createReviewApiMiddleware(service, { base: '/__ai-i18n/api' }),
      );
    },
  };
}
```

`base` 是完整前缀，直接交给 `server.middlewares.use()` 时不要再另外指定挂载路径。默认值即 `/__ai-i18n/api`。

## HTTP 接口

| 接口               | 方法 | 请求体                          | 响应             |
| ------------------ | ---- | ------------------------------- | ---------------- |
| `${base}/snapshot` | GET  | —（可选 `?locale=<locale>`）    | `ReviewSnapshot` |
| `${base}/scan`     | POST | —（可选 `?locale=<locale>`）    | `ReviewSnapshot` |
| `${base}/set`      | POST | `{ locale, key, layer, value }` | `ReviewSnapshot` |
| `${base}/remove`   | POST | `{ locale, key, layer }`        | `ReviewSnapshot` |

- `ReviewSnapshot` 为 `{ sourceLang, locales, files, entries }`；`ReviewEntry` 为 `{ key, source, comment?, locations, base, manual, fallback? }`。
- 写请求必须是同源 `application/json`，`Origin` 与开发服务器主机（或配置的 `origin`）一致，请求体不超过 64 KiB。
- `scan` 会重建当前入口的模块图与文案位置索引，不要在输入过程中调用。
- 页面与接口需同源；跨域的自定义页面无法写入。

## 错误

失败时返回 `{ error: { code, zh, en } }`，`code` 是稳定标识，`zh` / `en` 只用于展示。

| `code`                            | 状态码 | 含义与处理                                                 |
| --------------------------------- | ------ | ---------------------------------------------------------- |
| `WRITE_COMMITTED_SNAPSHOT_FAILED` | 500    | 修改已写盘，但返回快照失败。重新读取快照，**不要重复提交** |
| `TEMPLATE_TOKEN_MISMATCH`         | 400    | 译文缺少或多出原文的模板占位符，修正后重试                 |
| `UNKNOWN_MESSAGE`                 | 400    | 该 key 已不在活跃文案中，先重新扫描                        |
| `UNKNOWN_LOCALE`                  | 400    | 语言不在 `locales` 配置中                                  |
| `INVALID_INPUT`                   | 400    | 缺少字段或 `layer` 不是 `base` / `manual`                  |
| `SAME_ORIGIN_REQUIRED`            | 403    | 写请求来源不同源                                           |
| `JSON_REQUIRED`                   | 415    | 写请求不是 `application/json`                              |
| `BODY_TOO_LARGE`                  | 413    | 请求体超过 64 KiB                                          |
| `DUPLICATE_JSON_KEY`              | 409    | 目标 JSON 文件本身含有重复 key，需先修复文件               |

## 相关内容

- [`resolveAiI18nReviewService()`](/api/vite/functions/resolve-ai-i18n-review-service)
- [翻译校对](/guide/basic/translation-review)
