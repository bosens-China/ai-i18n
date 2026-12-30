import { diagnosticMessage } from '@ai-i18n/core/diagnostics';

const DEFAULT_ATTRIBUTES = [
  'alt',
  'aria-label',
  'placeholder',
  'title',
  'content',
] as const;

/**
 * HTML 模板 `t()` 提取器选项。
 * Options for extracting `t()` calls from HTML files.
 */
export interface HtmlExtractorOptions {
  /**
   * 允许提取 `t()` 调用的小写 HTML 属性名列表（除文本节点外）。
   * Lowercase HTML attribute names inspected for `t()` calls in addition to text nodes.
   * @default ['alt', 'aria-label', 'placeholder', 'title', 'content']
   */
  attributes?: readonly string[];
}

export interface HtmlExtractor {
  readonly kind: 'html';
  readonly attributes: readonly string[];
}

/** 校验并规范化 HTML 提取器配置，供插件与配置文件加载器共同复用。 */
export function html(options: HtmlExtractorOptions = {}): HtmlExtractor {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError(
      diagnosticMessage(
        '[ai-i18n] 配置项 html 必须是布尔值或 { attributes?: string[] } 对象。',
        '[ai-i18n] Config option "html" must be a boolean or an object like { attributes?: string[] }.',
      ),
    );
  }
  const attributes = options.attributes ?? DEFAULT_ATTRIBUTES;
  if (!Array.isArray(attributes)) {
    throw new TypeError(
      diagnosticMessage(
        '[ai-i18n] 配置项 html.attributes 必须是字符串数组。',
        '[ai-i18n] Config option "html.attributes" must be an array of strings.',
      ),
    );
  }
  for (let index = 0; index < attributes.length; index++) {
    const attribute = attributes[index];
    if (typeof attribute !== 'string') {
      throw new TypeError(
        diagnosticMessage(
          `[ai-i18n] 配置项 html.attributes[${index}] 必须是字符串。`,
          `[ai-i18n] Config option "html.attributes[${index}]" must be a string.`,
        ),
      );
    }
    if (!/^[a-z][a-z0-9-]*$/.test(attribute)) {
      throw new Error(
        diagnosticMessage(
          `[ai-i18n] HTML 属性“${attribute}”无效。`,
          `[ai-i18n] Invalid HTML attribute "${attribute}".`,
        ),
      );
    }
  }
  return { kind: 'html', attributes: [...new Set(attributes)] };
}
