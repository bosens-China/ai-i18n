/** 转义 HTML/XML 文本节点中的特殊字符。 */
export function escapeHtmlText(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/** 转义 HTML/XML 属性值中的特殊字符（含双引号与单引号）。 */
export function escapeHtmlAttribute(value: string): string {
  return escapeHtmlText(value)
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
