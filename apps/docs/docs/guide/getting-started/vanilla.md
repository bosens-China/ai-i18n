---
title: Vanilla 快速上手
description: 在 Vite Vanilla TypeScript 项目中安装 ai-i18n 并完成首次翻译
---

## 开始前

ai-i18n 要求 Vite 8 或更高版本、Node.js 20.19+（20.x）或 22.12+，当前只支持浏览器端应用。需要 SSR 或按请求选择语言的项目暂不适合接入当前版本。

## 创建项目

下面以 pnpm 和 TypeScript 模板为例：

```sh
pnpm create vite ai-i18n-vanilla --template vanilla-ts
cd ai-i18n-vanilla
pnpm install
pnpm add @ai-i18n/vite@^2.0.0
```

安装前请按[版本选择与升级](/guide/getting-started/versions)确认 npm 发布状态；尚无正式版时显式选择 `@alpha`。

已有 Vite 项目可以跳过创建步骤，直接安装 `@ai-i18n/vite@^2.0.0`。

## 配置 Vite

在 `vite.config.ts` 中注册 `aiI18n()`。没有检测到 Vue 或 React Vite 插件时，插件自动使用
Vanilla 模式：

```ts
import { aiI18n } from '@ai-i18n/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [aiI18n()],
});
```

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

## 翻译并更新 DOM

从虚拟模块导入 Runtime API。Vanilla 模式需要在语言变化后主动更新 DOM：

```ts
import { getLangs, setLang, subscribe, t } from 'virtual:ai-i18n';

function render() {
  document.querySelector('#app')!.textContent = t('保存');
}

render();
const unsubscribe = subscribe(render);

console.log(getLangs());
await setLang('en-US');

window.addEventListener('pagehide', () => unsubscribe(), { once: true });
```

## 运行与验证

```sh
pnpm dev
pnpm build
```

Dev 只加载现有资源，不自动翻译或写入提取索引。首次接入后执行完整构建，确认入口可达源码均已提取。生成文件及 Git 提交规则见[生成文件与 Git](/guide/basic/directory)。

## 下一步

- [保存语言偏好](/api/vite/interfaces/ai-i18n-persist-options)：按需使用 localStorage 记住用户选择。
- [测试（Vitest）](/guide/quality/testing)：使用专用内存 Runtime 测试业务模块。
- [通用文案写法](/guide/basic/static-analysis/common)：处理动态值、文案集合和业务枚举。
