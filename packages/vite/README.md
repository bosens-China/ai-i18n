# @ai-i18n/vite

Vite 8+ 浏览器应用的轻量国际化插件与内置 CLI，支持 Vanilla、Vue 3 和 React 18+（Node.js **22.12.0+**）。

```ts
// ai-i18n.config.ts
import { defineConfig } from '@ai-i18n/vite/config';

export default defineConfig({
  sourceLang: 'zh-CN',
  locales: [
    { value: 'zh-CN', label: '中文' },
    { value: 'en-US', label: 'English' },
  ],
});
```

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import { aiI18n } from '@ai-i18n/vite';

export default defineConfig({ plugins: [aiI18n()] });
```

```ts
import { t } from 'virtual:ai-i18n';

t('保存'); // 全局
t('保存', { comment: '按钮' }); // 带语境注解的独立 key：保存#按钮
```

## 译文文件与拆包

- `i18n/locales/<locale>.json`：基础译文（纯 `key -> value`，同时作为下次扫描/构建的过滤基线）。
- `i18n/locales/<locale>.manual.json`：人工校准层（优先级最高，永远不被自动翻译覆盖）。
- Dev 在内存中实时合并读取两份 JSON，修改任意 JSON 自动热更新，不扫全盘、不调 `adapter`、不拆包。
- Build 合并为唯一生产产物并按默认策略或 `splitChunk({ key, files, value })` 拆包到 `dist/locales/`，业务代码零侵入按需加载并驱动 `LangLoadState`。
- 可选 `adapter(catalog)` 仅接收缺译项并写回 `<locale>.json`；可选 `transformLocale({ locale, messages })` 可在输出生产产物前做最后改写。

## 内置 CLI（`ai-i18n`）

所有命令支持 `--config <file>` 与 `--json`：

- `ai-i18n scan [--no-adapter]`：全量扫描并重建本地 JSON 提取索引（`node_modules/.cache/ai-i18n/<app-hash>.json`）。
- `ai-i18n list [--locale L] [--missing] [--search text]`：列出文案、源码位置与当前层级。
- `ai-i18n set --locale L (--key K --value V | --input file) [--manual] [--overwrite]`：写入译文（默认基础层，显式 `--manual` 才写人工层）。
- `ai-i18n remove --locale L (--key K ... | --input file) [--manual]`：删除指定 key。
- `ai-i18n check [--locale L]`：检查缺译与占位符一致性。
- `ai-i18n prune [--locale L] [--dry-run] [--manual]`：清理源码中不再使用的过期 key。

需要查看阶段耗时时运行 `DEBUG=ai-i18n vite build`。完整说明见[用户文档](https://bosens-china.github.io/ai-i18n/)。
