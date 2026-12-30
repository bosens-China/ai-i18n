import type { LangOption } from '@ai-i18n/core';
import type { AiI18nFramework } from '../framework/framework.js';
import type { HtmlExtractorOptions } from '../html/html.js';
import type { TranslationAdapter } from '../store/translation-adapter.js';

/**
 * 生产构建 HTML 中的语言资源预加载提示配置。
 * HTML resource hint options for production locale packets.
 */
export interface AiI18nLocaleLoadingOptions {
  /**
   * 注入 `<link rel="preload">` 的目标语言列表；当 `defaultLang !== sourceLang` 时，`defaultLang` 会自动加入。
   * Target locales to emit `<link rel="preload">` hints for; `defaultLang` is added automatically when `defaultLang !== sourceLang`.
   * @default []
   */
  preload?: readonly string[];
  /**
   * 注入 `<link rel="prefetch">` 的目标语言列表，不能包含 `sourceLang`、`defaultLang` 或已在 `preload` 中的语言。
   * Target locales to emit `<link rel="prefetch">` hints for; cannot contain `sourceLang`, `defaultLang`, or locales in `preload`.
   * @default []
   */
  prefetch?: readonly string[];
}

/**
 * 浏览器端语言持久化配置。
 * Browser language persistence configuration.
 */
export interface AiI18nPersistOptions {
  /**
   * 保存当前语言所用的 `localStorage` 键名。
   * `localStorage` key used to persist the active language.
   * @default 'ai-i18n:lang'
   */
  key: string;
}

/**
 * 终端诊断与构建摘要配置。
 * Terminal diagnostic and build summary options.
 */
export interface AiI18nDiagnosticsOptions {
  /**
   * 是否在生产构建结束时输出译文覆盖率与构建总耗时摘要（分阶段耗时需通过环境变量 `DEBUG=ai-i18n` 开启）。
   * Whether to print the translation coverage and total build duration summary at the end of a production build (use `DEBUG=ai-i18n` for per-stage timings).
   * @default true
   */
  buildSummary?: boolean;
}

/**
 * `ai-i18n.config.*` 支持的完整插件选项。
 * Full plugin options supported in `ai-i18n.config.*`.
 */
export interface AiI18nOptions {
  /**
   * 可选的一次性翻译适配器；仅在构建或显式扫描时接收缺失译文，结果写回 `<locale>.json`（不覆盖 `*.manual.json`）。
   * Optional one-shot translation adapter; receives only missing messages during build/scan and writes results to `<locale>.json` (never overwrites `*.manual.json`).
   * @default undefined
   */
  adapter?: TranslationAdapter;
  /**
   * 目标框架模式；省略时根据已注册的 Vite 插件自动检测（Vue / React / Vanilla）。
   * Target framework mode; auto-detected from registered Vite plugins (`vue` / `react` / `vanilla`) when omitted.
   * @default 自动检测，未检测到 Vue/React 插件时为 'vanilla' / Auto-detected ('vanilla' fallback)
   */
  framework?: AiI18nFramework;
  /**
   * 是否自动导入当前框架的 `virtual:ai-i18n` 运行时 API；开启时也会生成全局类型声明。
   * Whether to auto-import framework `virtual:ai-i18n` runtime APIs and generate global type declarations.
   * @default false
   */
  autoImport?: boolean;
  /**
   * 自动生成 TypeScript 声明文件的输出路径（相对配置文件）；设为 `false` 可关闭生成。
   * Output path (relative to the config file) for generated TypeScript declarations; set `false` to disable.
   * @default 'src/ai-i18n.d.ts'
   */
  dts?: string | false;
  /**
   * 源码文案所使用的源语言标识；必须存在于 `locales` 中。
   * Source language identifier used in source code; must match a `value` in `locales`.
   * @default 'zh-CN'
   */
  sourceLang?: string;
  /**
   * 首次访问且无持久化记录时的默认激活语言；必须存在于 `locales` 中。
   * Initial active language when no persisted preference exists; must match a `value` in `locales`.
   * @default 与 sourceLang 相同 / Same as `sourceLang`
   */
  defaultLang?: string;
  /**
   * 应用支持的所有语言选项（有序且 `value` 唯一）。
   * Ordered list of supported language options with unique `value` identifiers.
   * @default sourceLang 为 'zh-CN' 时为 `[{ value: 'zh-CN', label: '中文' }, { value: 'en-US', label: 'English' }]`，否则为 `[{ value: sourceLang, label: sourceLang }]`
   */
  locales?: readonly LangOption[];
  /**
   * 是否通过 `localStorage` 持久化当前语言；传入 `{ key }` 可自定义键名，传入 `false` 关闭持久化。
   * Persist active language in `localStorage`; pass `{ key }` to customize the storage key or `false` to disable.
   * @default true (key: 'ai-i18n:lang')
   */
  persist?: boolean | AiI18nPersistOptions;
  /**
   * 生产构建 HTML 中的语言资源 `preload` / `prefetch` 提示配置。
   * Production HTML `preload` / `prefetch` resource hints for locale packets.
   * @default {}
   */
  loading?: AiI18nLocaleLoadingOptions;
  /**
   * 生产构建时若任一目标语言存在缺译，是否立即中断构建并报错（适合 CI 门禁）。
   * Fail the production build if any target locale has missing translations (recommended for CI gates).
   * @default false
   */
  failOnMissingTranslations?: boolean;
  /**
   * 存放 `locales/` 译文文件的目录路径（相对配置文件；本地扫描索引位于 `node_modules/.cache/ai-i18n/`）。
   * Directory path (relative to the config file) storing `locales/` translation files (the local scan index lives in `node_modules/.cache/ai-i18n/`).
   * @default 'i18n'
   */
  directory?: string;
  /**
   * 诊断与构建摘要输出控制。
   * Diagnostic and build summary output options.
   * @default { buildSummary: true }
   */
  diagnostics?: AiI18nDiagnosticsOptions;
  /**
   * 是否提取并转换 HTML 文件中的 `t()` 调用；传入对象可自定义提取的 HTML 属性名，传入 `false` 关闭。
   * Extract and transform `t()` calls in HTML files; pass an object to customize attributes or `false` to disable.
   * @default true
   */
  html?: boolean | HtmlExtractorOptions;
  /**
   * 生产语言包拆包策略；默认按入口与异步 chunk 自动拆包，传入 `false` 合并为单个 `common` 包，传入函数可自定义分组名。
   * Production locale packet splitting strategy; defaults to automatic entry/async splitting, `false` emits a single `common` packet, or a function returns a custom group name.
   * @default 自动按入口与异步 chunk 拆包 / Automatic entry & async chunk splitting
   */
  splitChunk?:
    | false
    | ((ctx: {
        key: string;
        files: readonly string[];
        value: string;
      }) => string);
  /**
   * 在生产语言包写入磁盘前对指定语言的译文映射做最终改写（不修改仓库源文件）。
   * Final hook to transform a locale's message map before emitting production packets (does not mutate repository files).
   * @default undefined
   */
  transformLocale?: (ctx: {
    locale: string;
    messages: Record<string, string>;
  }) => Record<string, string> | Promise<Record<string, string>>;
}
