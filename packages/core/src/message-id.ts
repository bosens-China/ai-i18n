export interface TranslationOptions {
  comment?: string;
}

function escapeMessageIdPart(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('#', '\\#');
}

export function normalizeComment(comment?: string): string | undefined {
  const normalized = comment?.trim();
  return normalized ? normalized : undefined;
}

export function createMessageId(
  source: string,
  options?: TranslationOptions,
): string {
  const comment = normalizeComment(options?.comment);
  const escapedSource = escapeMessageIdPart(source);
  return comment === undefined
    ? escapedSource
    : `${escapedSource}#${escapeMessageIdPart(comment)}`;
}

/** 位置索引只保存 key；反解时保留被转义的井号和反斜杠。 */
export function parseMessageId(key: string): {
  source: string;
  comment?: string;
} {
  const parts = [''];
  for (let index = 0; index < key.length; index++) {
    const char = key[index]!;
    if (char === '\\' && index + 1 < key.length)
      parts[parts.length - 1] += key[++index];
    else if (char === '#' && parts.length === 1) parts.push('');
    else parts[parts.length - 1] += char;
  }
  return {
    source: parts[0]!,
    ...(parts.length > 1 ? { comment: parts[1]! } : {}),
  };
}

export function translationComment(
  options?: TranslationOptions,
): string | undefined {
  return normalizeComment(options?.comment);
}
