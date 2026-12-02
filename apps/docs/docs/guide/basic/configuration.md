---
title: 独立配置与多应用
description: 使用 ai-i18n.config.ts 配置应用，并在 monorepo 中区分不同应用
---

每个应用使用一份 `ai-i18n.config.ts`，Vite 中只注册插件。项目配置按 ESM 加载；使用 `.ts` 时，在应用 `package.json` 中设置 `"type": "module"`。

```ts title="ai-i18n.config.ts"
import { defineConfig } from '@ai-i18n/vite/config';

export default defineConfig({
  sourceLang: 'zh-CN',
  locales: [
    { value: 'zh-CN', label: '中文' },
    { value: 'en-US', label: 'English' },
  ],
});
```

```ts title="vite.config.ts"
import { defineConfig } from 'vite';
import { aiI18n } from '@ai-i18n/vite';

export default defineConfig({ plugins: [aiI18n()] });
```

保留项目已有的 Vue、React 等插件。业务配置字段见 [AiI18nOptions](/api/vite/interfaces/ai-i18n-options)。`defineConfig` 接受配置对象，或同步/异步的 `({ command, mode }) => ({ ... })` 配置函数。

## 默认值

- `sourceLang`：默认 `'zh-CN'`。
- `defaultLang`：默认继承 `sourceLang`。
- `locales`：默认 `[{ value: 'zh-CN', label: '中文' }, { value: 'en-US', label: 'English' }]`；若自定义了 `sourceLang` 且省略 `locales`，则回退为 `[{ value: sourceLang, label: sourceLang }]`。
- `persist`：默认 `true`（键名为 `'ai-i18n:lang'`），传 `false` 关闭持久化。
- `directory`：默认配置文件旁的 `i18n/`。
- `dts`：默认配置文件旁的 `src/ai-i18n.d.ts`，传 `false` 关闭。

## 查找与路径

- `aiI18n()` 默认读取 Vite root 下的 `ai-i18n.config.ts`；找不到时明确报错。
- 可通过 `aiI18n({ configFile: '../ai-i18n.config.ts' })` 指定配置文件路径。
- 独立配置中的 `root` 默认是配置文件所在目录；当 Vite 使用其他 root 时显式设置该字段，确保两边指向同一目录。
- `root`、`directory` 和 `dts` 均以配置文件所在目录为基准，不受命令工作目录影响。

## 排查耗时

Build 结束默认输出一行文案覆盖率汇总。需要查看各阶段耗时时，无需修改配置文件，直接通过环境变量运行即可：

```sh
DEBUG=ai-i18n pnpm build
```
