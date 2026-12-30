import path from 'node:path';
import type { TranslationValue } from '@ai-i18n/core';
import type {
  HtmlTagDescriptor,
  IndexHtmlTransformContext,
  ResolvedConfig,
} from 'vite';
import type { NormalizedAiI18nOptions } from '../state/project-state.js';
import { localePacketUrl } from '../runtime/packet-path.js';
import { escapeHtmlAttribute } from '../shared/html-escape.js';

const VIRTUAL_LOCALE_PREFIX = 'virtual:ai-i18n/locale/';
const DEV_LOCALE_WRAPPER_PREFIX = `${VIRTUAL_LOCALE_PREFIX}__dev_wrapper__/`;
const PUBLIC_LOCALE_PREFIX = '/@ai-i18n/locale/';

export const RESOLVED_LOCALE_PREFIX = `\0${VIRTUAL_LOCALE_PREFIX}`;
const RESOLVED_DEV_LOCALE_WRAPPER_PREFIX = `\0${DEV_LOCALE_WRAPPER_PREFIX}`;

export function localeModuleId(locale: string): string {
  return `${VIRTUAL_LOCALE_PREFIX}${encodeURIComponent(locale)}`;
}

export function resolvedLocaleModuleId(locale: string): string {
  return `\0${localeModuleId(locale)}`;
}

export function resolvedLocaleRequestId(id: string, locale: string): string {
  return id.split('?')[0]!.startsWith(VIRTUAL_LOCALE_PREFIX)
    ? resolvedLocaleModuleId(locale)
    : `${RESOLVED_DEV_LOCALE_WRAPPER_PREFIX}${encodeURIComponent(locale)}`;
}

export function publicLocaleModuleId(locale: string, base = '/'): string {
  const prefix =
    base && base !== './'
      ? `${base.endsWith('/') ? base : `${base}/`}`.replace(/\/+$/, '/')
      : '/';
  return `${prefix}${PUBLIC_LOCALE_PREFIX.slice(1)}${encodeURIComponent(locale)}.js`;
}

function safeDecodeURIComponent(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return;
  }
}

export function localeFromRequest(id: string): string | undefined {
  const cleanId = id.split('?')[0]!;
  if (cleanId.startsWith(VIRTUAL_LOCALE_PREFIX)) {
    return safeDecodeURIComponent(cleanId.slice(VIRTUAL_LOCALE_PREFIX.length));
  }
  const publicIndex = cleanId.indexOf(PUBLIC_LOCALE_PREFIX);
  if (publicIndex < 0 || !cleanId.endsWith('.js')) return;
  return safeDecodeURIComponent(
    cleanId.slice(publicIndex + PUBLIC_LOCALE_PREFIX.length, -'.js'.length),
  );
}

export function localeFromResolvedId(id: string): string | undefined {
  if (
    !id.startsWith(RESOLVED_LOCALE_PREFIX) ||
    id.startsWith(RESOLVED_DEV_LOCALE_WRAPPER_PREFIX)
  ) {
    return;
  }
  return safeDecodeURIComponent(id.slice(RESOLVED_LOCALE_PREFIX.length));
}

export function localeFromResolvedWrapperId(id: string): string | undefined {
  if (!id.startsWith(RESOLVED_DEV_LOCALE_WRAPPER_PREFIX)) return;
  return safeDecodeURIComponent(
    id.slice(RESOLVED_DEV_LOCALE_WRAPPER_PREFIX.length),
  );
}

export function localeModuleCode(
  messages: Record<string, TranslationValue>,
): string {
  return `
const messages = JSON.parse(${JSON.stringify(JSON.stringify(messages))});
export default messages;
if (import.meta.hot) import.meta.hot.accept();
`;
}

export function localeModuleWrapperCode(locale: string): string {
  return `
// modulepreload 只预取 wrapper，避免在业务模块完成分析前冻结不完整的语言快照。
const messages = import(${JSON.stringify(localeModuleId(locale))}).then((module) => module.default);
export default messages;
if (import.meta.hot) import.meta.hot.accept();
`;
}

export function localeLoadersCode(
  options: NormalizedAiI18nOptions,
  base: string,
): string {
  if (!options.loading) return 'undefined';
  return `{
${options.locales
  .filter((locale) => locale.value !== options.sourceLang)
  .map((locale) => {
    const id = publicLocaleModuleId(locale.value, base);
    return `${JSON.stringify(locale.value)}: () => import(${JSON.stringify(id)}).then((module) => module.default)`;
  })
  .join(',\n')}
}`;
}

export function localeHintTags(
  config: ResolvedConfig,
  options: NormalizedAiI18nOptions,
): HtmlTagDescriptor[] {
  if (!options.loading) return [];
  return [
    ...hintTags(config, options.loading.preload, 'modulepreload'),
    ...hintTags(config, options.loading.prefetch, 'prefetch'),
  ];
}

export function injectBuiltLocaleHints(
  bundle: NonNullable<IndexHtmlTransformContext['bundle']>,
  config: ResolvedConfig,
  options: NormalizedAiI18nOptions,
  hashes?: Record<string, Record<string, string>>,
): void {
  if (!options.loading) return;
  const hints = [
    ...builtHints(options.loading.preload, 'modulepreload', hashes),
    ...builtHints(options.loading.prefetch, 'prefetch', hashes),
  ];
  if (!hints.length) return;

  for (const item of Object.values(bundle)) {
    if (
      item.type !== 'asset' ||
      !item.fileName.endsWith('.html') ||
      typeof item.source !== 'string'
    ) {
      continue;
    }
    const source = item.source;
    const tags = hints
      .filter(({ locale }) => {
        const escapedLocale = escapeHtmlAttribute(locale);
        return !source.includes(`data-ai-i18n-locale="${escapedLocale}"`);
      })
      .map(({ locale, fileName, rel }) => {
        const href = escapeHtmlAttribute(
          outputUrl(config.base, item.fileName, fileName),
        );
        const escapedLocale = escapeHtmlAttribute(locale);
        return `<link rel="${rel}" as="fetch" crossorigin href="${href}" data-ai-i18n-locale="${escapedLocale}">`;
      })
      .join('');
    if (!tags) continue;
    // 使用函数替换，避免 locale 或 base 中的 $& / $' 触发正则替换模式。
    item.source = /<\/head>/i.test(source)
      ? source.replace(/<\/head>/i, () => `${tags}</head>`)
      : `${tags}${source}`;
  }
}

function hintTags(
  config: ResolvedConfig,
  locales: readonly string[],
  rel: 'modulepreload' | 'prefetch',
): HtmlTagDescriptor[] {
  return locales.flatMap((locale) => {
    const href =
      config.command === 'serve'
        ? publicLocaleModuleId(locale, config.base)
        : undefined;
    return href
      ? [
          {
            tag: 'link',
            attrs: {
              rel,
              href,
              'data-ai-i18n-locale': locale,
            },
            injectTo: 'head' as const,
          },
        ]
      : [];
  });
}

function builtHints(
  locales: readonly string[],
  rel: 'modulepreload' | 'prefetch',
  hashes?: Record<string, Record<string, string>>,
) {
  return locales.map((locale) => {
    const hash =
      hashes && Object.hasOwn(hashes, locale)
        ? hashes[locale]!.common
        : undefined;
    return {
      locale,
      fileName: `locales/${localePacketUrl(locale, 'common', hash)}`,
      rel: rel === 'modulepreload' ? 'preload' : 'prefetch',
    };
  });
}

function outputUrl(base: string, htmlFile: string, assetFile: string): string {
  if (base && base !== './') {
    const prefix = base.endsWith('/') ? base : `${base}/`;
    return `${prefix}${assetFile}`;
  }
  const relative = path.posix.relative(path.posix.dirname(htmlFile), assetFile);
  return relative.startsWith('.') ? relative : `./${relative}`;
}
