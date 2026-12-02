/** 与 @ai-i18n/core 保持一致的模板占位符正则，匹配 {{0}}、{{=0}} 等形式。 */
const TEMPLATE_TOKEN_RE = /\{\{(=*)(\d+)\}\}/g;

export interface PlaceholderValidation {
  valid: boolean;
  missing: string[];
  extra: string[];
  sourceTokens: string[];
}

export interface TextSegment {
  text: string;
  isToken: boolean;
}

export function extractTemplateTokens(message: string): string[] {
  return [...message.matchAll(TEMPLATE_TOKEN_RE)].map((match) => match[0]);
}

function countTokens(tokens: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const token of tokens) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return counts;
}

/**
 * 校验译文中的模板占位符集合是否与原文完全一致（包含重复出现次数）。
 */
export function validatePlaceholders(
  source: string,
  translation: string,
): PlaceholderValidation {
  const sourceTokens = extractTemplateTokens(source);
  const targetTokens = extractTemplateTokens(translation);
  const sourceCounts = countTokens(sourceTokens);
  const targetCounts = countTokens(targetTokens);

  const missing: string[] = [];
  const extra: string[] = [];

  for (const [token, count] of sourceCounts) {
    const diff = count - (targetCounts.get(token) ?? 0);
    if (diff > 0) {
      missing.push(diff > 1 ? `${token} ×${diff}` : token);
    }
  }
  for (const [token, count] of targetCounts) {
    const diff = count - (sourceCounts.get(token) ?? 0);
    if (diff > 0) {
      extra.push(diff > 1 ? `${token} ×${diff}` : token);
    }
  }

  return {
    valid: missing.length === 0 && extra.length === 0,
    missing,
    extra,
    sourceTokens,
  };
}

/** 将原文切分为普通文本与占位符片段，便于安全高亮渲染。 */
export function splitTemplateSegments(source: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let lastIndex = 0;
  for (const match of source.matchAll(TEMPLATE_TOKEN_RE)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      segments.push({ text: source.slice(lastIndex, index), isToken: false });
    }
    segments.push({ text: match[0], isToken: true });
    lastIndex = index + match[0].length;
  }
  if (lastIndex < source.length) {
    segments.push({ text: source.slice(lastIndex), isToken: false });
  }
  return segments;
}
