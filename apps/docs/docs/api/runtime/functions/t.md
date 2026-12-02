---
title: t()
description: 翻译静态文案、文案树或带动态值的模板字符串
---

从 `virtual:ai-i18n` 导入：

```ts
import { t } from 'virtual:ai-i18n';
```

## 签名

```ts
function t(source: string, options?: TranslationOptions): string;
function t(strings: TemplateStringsArray, ...values: unknown[]): string;
function t<T extends MessageTree>(messages: T): TranslatedMessageTree<T>;
```

## 参数

| 参数      | 类型                                                             | 必填 | 作用                              |
| --------- | ---------------------------------------------------------------- | ---- | --------------------------------- |
| `source`  | `string`                                                         | 是   | 源文案，也是缺译时的最终回退值。  |
| `options` | [`TranslationOptions`](/api/vite/interfaces/translation-options) | 否   | 通过静态 `comment` 指定语境身份。 |

```ts
t('保存');
t('保存', { comment: '按钮' });
t('提交', { comment: '创建 Git 提交' });
```

## 文案树

整棵静态对象或数组可以直接传给 `t()`。每个字符串叶子都会翻译，返回值保持原有结构；数字、布尔值、`bigint`、`null` 与 `undefined` 原样保留。需要成员级语境或动态索引时，使用 [`defineI18nMessages()`](/api/runtime/macros/define-i18n-messages) 后逐项调用 `t()`。

相同原文搭配不同的 `comment` 会作为不同身份分别翻译。运行时若带 `comment` 的条目缺译，会先借用同原文全局译文兜底，再回退原文；但在 Agent 的缺译检查与构建门禁中仍视为缺译。

## Tagged template

```ts
t`你好 ${user.name}，你有 ${unreadCount} 条消息`;
```

表达式会转换为 `{{0}}`、`{{1}}` 等占位符。译文可调整占位符顺序，但占位符集合必须与原文一致。

:::warning 不要长期保存译后字符串
已经写入 state、storage 或请求体的字符串不会随语言切换更新。持久数据和业务判断应保存稳定语义 code，在展示层调用 `t()`。
:::

Vue 模式的顶层 `t` 自动追踪响应性；React 组件通过 [`useI18n()`](/api/runtime/react/use-i18n) 订阅语言切换。更多写法见[通用文案写法](/guide/basic/static-analysis/common)。
