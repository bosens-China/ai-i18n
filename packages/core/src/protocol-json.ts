import { diagnosticMessage } from './diagnostics.js';

export class DuplicateJsonKeyError extends SyntaxError {
  readonly zh: string;
  readonly en: string;
  constructor(
    readonly file: string,
    readonly pointer: string,
    readonly first: { line: number; column: number },
    readonly duplicate: { line: number; column: number },
  ) {
    const zh = `[ai-i18n] JSON 文件“${file}”在 ${duplicate.line}:${duplicate.column} 存在值冲突的重复键 ${pointer}（首次位于 ${first.line}:${first.column}）。请确认并保留一个值；文件未自动清理。`;
    const en = `[ai-i18n] Conflicting duplicate JSON key ${pointer} in "${file}" at ${duplicate.line}:${duplicate.column} (first at ${first.line}:${first.column}). Resolve the values before retrying; the file was not automatically cleaned.`;
    super(diagnosticMessage(zh, en));
    this.zh = zh;
    this.en = en;
    this.name = 'DuplicateJsonKeyError';
  }
}

const MAX_JSON_DEPTH = 256;

/** 原生解析负责语法；逐对象检查键，避免 JSON.parse 丢弃重复项后才开始校验。 */
export function parseProtocolJson(text: string, file: string) {
  const value: unknown = JSON.parse(text);
  const tokens = text.matchAll(
    /"(?:[^"\\]|\\[\s\S])*"|[{}[\],:]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/g,
  );
  let token = tokens.next().value!;
  let duplicateCount = 0;
  const advance = () => {
    token = tokens.next().value!;
  };
  let lineStarts: number[] | null = null;
  const location = (offset: number) => {
    if (!lineStarts) {
      // 仅在发现冲突键时按需构建行首偏移表，并用二分查找避免 O(M * N) 切片拆分。
      lineStarts = [0];
      for (let i = 0; i < text.length; i += 1) {
        const ch = text.charCodeAt(i);
        if (ch === 13) {
          if (text.charCodeAt(i + 1) === 10) i += 1;
          lineStarts.push(i + 1);
        } else if (ch === 10) {
          lineStarts.push(i + 1);
        }
      }
    }
    const clamped = Math.max(0, Math.min(offset, text.length));
    let low = 0;
    let high = lineStarts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (lineStarts[mid]! <= clamped) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    return {
      line: low + 1,
      column: clamped - lineStarts[low]! + 1,
    };
  };
  function inspect(pointer: string, depth: number): string {
    // 限制递归深度，避免极端嵌套 JSON 触发调用栈溢出（RangeError）。
    if (depth > MAX_JSON_DEPTH) {
      throw new SyntaxError(
        diagnosticMessage(
          `[ai-i18n] JSON 文件“${file}”嵌套深度超过 ${MAX_JSON_DEPTH}。`,
          `[ai-i18n] JSON file "${file}" exceeds maximum nesting depth of ${MAX_JSON_DEPTH}.`,
        ),
      );
    }
    const literal = token[0];
    advance();
    if (literal === '{') {
      const members = new Map<string, { normalized: string; offset: number }>();
      while (token[0] !== '}') {
        const key = JSON.parse(token[0]) as string;
        const offset = token.index!;
        advance(); // 冒号
        advance();
        const child = `${pointer}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
        const normalized = inspect(child, depth + 1);
        const previous = members.get(key);
        if (previous) {
          if (previous.normalized !== normalized) {
            throw new DuplicateJsonKeyError(
              file,
              child,
              location(previous.offset),
              location(offset),
            );
          }
          duplicateCount++;
        } else members.set(key, { normalized, offset });
        if (token[0] === ',') advance();
      }
      advance();
      return (
        '{' +
        [...members]
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([key, member]) => JSON.stringify(key) + ':' + member.normalized)
          .join(',') +
        '}'
      );
    }
    if (literal === '[') {
      const items: string[] = [];
      while (token[0] !== ']') {
        items.push(inspect(`${pointer}/${items.length}`, depth + 1));
        if (token[0] === ',') advance();
      }
      advance();
      return '[' + items.join(',') + ']';
    }
    // 数字保留原始表示，避免大整数被 Number 舍入后误判成相同值并删除。
    return literal.startsWith('"')
      ? JSON.stringify(JSON.parse(literal))
      : literal;
  }
  inspect('', 0);
  return { value, duplicateCount };
}
