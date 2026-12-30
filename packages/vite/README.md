# @ai-i18n/vite

Vite 8+ 浏览器应用的轻量国际化插件，支持 Vanilla、Vue 3 和 React 18+（Node.js **20.19+（20.x）或 22.12+**）。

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

## 快速参考

### 框架适配（自动检测）

插件根据 Vite 已注册插件自动识别框架（也可在 `ai-i18n.config.ts` 中通过 `framework` 显式指定），支持显式导入或 `autoImport: true` 自动注入：

| 框架      | 常用 API（`virtual:ai-i18n`）                                          | 说明                                                                                           |
| --------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Vanilla   | `t`、`setLang`、`getLang`、`getLangs`、`getLangLoadState`、`subscribe` | 通过 `subscribe()` 响应语言切换                                                                |
| Vue 3     | 以上 + `useI18n`、`tRef`、`i18nComputed`、`tComputed`                  | Composition API 使用 `useI18n()` / `tRef()`；Options API 使用 `i18nComputed()` / `tComputed()` |
| React 18+ | 以上 + `useI18n`                                                       | 组件渲染内通过 `const { t } = useI18n()` 订阅更新，兼容 React Compiler                         |

编译宏 `defineI18nMessages(messages)` 无需 `import`，用于标记可静态提取的文案对象或数组。

### TypeScript 声明与 `autoImport`

- 默认在 `vite dev` 和 `vite build` 时自动生成 `src/ai-i18n.d.ts`（可通过 `dts` 修改路径或设为 `false` 关闭），并同步反映当前框架与 `autoImport` 配置。
- Vue + `autoImport: true` 还会生成同级 `.vue.d.ts` 通过 `ComponentCustomProperties` 为 `<template>` 声明 `t()`；该声明仅供模板使用，请勿在 `<script>` 中调用 `this.t()`（应直接调用词法作用域的 `t()`）。
- `@ai-i18n/vite/client` 仅作为 `dts: false` 时的极简 Vanilla 兜底类型（不含 Vue/React 扩展 API），常规项目直接使用自动生成的 `src/ai-i18n.d.ts` 即可。
- 建议将 `ai-i18n.config.ts` 加入项目的 `tsconfig.node.json`（或 Vanilla 的 `tsconfig.json`），且在 `ai-i18n.config.ts` 中优先从 `@ai-i18n/vite/config` 导入 `defineConfig` 以避免加载完整插件依赖。

### Vitest 单元测试

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';
import { aiI18nVitest } from '@ai-i18n/vite/vitest';

export default defineConfig({
  plugins: [aiI18nVitest()],
});
```

`aiI18nVitest()` 会自动读取 Vite root 下的 `ai-i18n.config.*`（未找到时回退到默认配置），也可传入 `configFile` 或内联选项覆盖语言、框架、`persist` 与 `autoImport`。测试插件使用独立内存 Runtime：**不读取项目 `i18n/locales/*.json`**、调用 `setLang()` 后 `t()` 仍返回源文/源文案树，且默认 `persist: false` 以避免跨用例 `localStorage` 状态污染（如需测试持久化可显式传 `persist: true`）。

### 浏览器目标与 Top-Level Await

生产构建在启用按需拆包（默认行为）时，会使用原生 ES 模块的 **Top-Level `await`** 在懒加载模块与 HTML 桥接脚本执行前激活对应语言包，要求现代 ESM 浏览器 `build.target`（符合 Vite 8 默认目标）。设置 `splitChunk: false` 可关闭分包与逐模块 / HTML 桥接的 `await __activateModule(...)` TLA；`virtual:ai-i18n` 入口初始化仍会保留顶层 `await runtime.ready`（在 `defaultLang !== sourceLang` 时等待初始语言包就绪）。

## 译文文件与拆包

- `i18n/locales/<locale>.json`：基础译文（纯 `key -> value`，同时作为下次扫描/构建的过滤基线）。
- `i18n/locales/<locale>.manual.json`：人工校准层（优先级最高，永远不被自动翻译覆盖）。
- Dev 在内存中实时合并读取两份 JSON，修改任意 JSON 自动热更新，不扫全盘、不调 `adapter`、不拆包。
- Build 合并为唯一生产产物并按默认策略或 `splitChunk({ key, files, value })` 拆包到 `dist/locales/<locale>/<chunk>.<hash>.json`，业务代码零侵入按需加载并驱动 `LangLoadState`。
- 可选 `adapter(catalog)` 仅接收缺译项并写回 `<locale>.json`；可选 `transformLocale({ locale, messages })` 可在输出生产产物前做最后改写。

## Agent Skills

- **`integrate-ai-i18n`**：安装、配置、框架接入（Vanilla / Vue / React）、ESLint、Vitest、Review 与迁移的完整权威指南。
- **`use-ai-i18n-cli`**：让 Agent 自动扫描源码文案、查找缺译、补齐译文并执行质量门禁。
