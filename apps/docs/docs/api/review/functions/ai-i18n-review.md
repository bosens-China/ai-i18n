---
title: aiI18nReview()
description: 在开发服务器中启用翻译校对页面
---

安装 `@ai-i18n/review` 后，从该包导入：

```ts
import { aiI18nReview } from '@ai-i18n/review';
```

## 签名

```ts
function aiI18nReview(options?: AiI18nReviewOptions): Plugin;

interface AiI18nReviewOptions {
  base?: string;
  origin?: string;
  printUrl?: boolean;
}
```

## 选项

- `base`：页面与 API 的同源路径前缀，默认 `/__ai-i18n/`。必须是非根路径，且不能包含协议、主机、查询串或哈希。
- `origin`：经反向代理或 TLS 卸载对外访问时，填浏览器看到的 HTTP(S) 来源。设置后，写请求的同源校验以它为准。
- `printUrl`：是否在开发服务器启动后打印页面地址，默认 `true`。

## 行为

- 仅在 `vite dev` 生效。`vite build` 与 `vite preview` 不会包含页面、脚本或接口。
- 需要与且只能与一个 `aiI18n()` 注册在同一份 Vite 配置中；否则启动时直接报错。
- 页面把基础译文写入 `i18n/locales/<locale>.json`，人工校准写入 `<locale>.manual.json`，保存后通过 Dev 热更新生效。

用户接入步骤与页面功能见[翻译校对](/guide/basic/translation-review)。

## 相关内容

- [翻译校对](/guide/basic/translation-review)
- [`aiI18n()`](/api/vite/functions/ai-i18n)
