import { diagnosticMessage } from './diagnostics.js';

export type TranslationValue = string | null;

export interface LangOption {
  value: string;
  label: string;
}

export interface ExtractedMessage {
  id: string;
  source: string;
  comment?: string;
  locations: Array<{ line: number; column: number }>;
}

export interface ExtractedFile {
  version: 1;
  source: string;
  messages: ExtractedMessage[];
}

export interface LocaleFileV1 {
  version: 1;
  locale: LangOption;
  messages: Record<string, TranslationValue>;
}

export class AiI18nSchemaError extends Error {
  constructor(chinese: string, english = chinese) {
    super(`[ai-i18n] ${diagnosticMessage(chinese, english)}`);
    this.name = 'AiI18nSchemaError';
  }
}

export class TranslationConflictError extends Error {
  constructor(
    readonly messageId: string,
    readonly locale: string,
  ) {
    super(
      diagnosticMessage(
        `[ai-i18n] 消息“${messageId}”在语言“${locale}”存在冲突的非空译文。`,
        `[ai-i18n] message "${messageId}" has conflicting non-null translations for locale "${locale}"`,
      ),
    );
    this.name = 'TranslationConflictError';
  }
}

export function parseExtractedFile(value: unknown): ExtractedFile {
  const root = record(value, 'extracted');
  exactKeys(root, ['version', 'source', 'messages'], 'extracted');
  exactVersion(root, 'extracted', 1);
  string(root.source, 'extracted.source');
  if (!Array.isArray(root.messages))
    fail('extracted.messages', '数组', 'an array');
  root.messages.forEach((message, index) => {
    const path = `extracted.messages.${index}`;
    const entry = record(message, path);
    exactKeys(entry, ['id', 'source', 'comment', 'locations'], path);
    string(entry.id, `${path}.id`);
    string(entry.source, `${path}.source`);
    if (entry.comment !== undefined) string(entry.comment, `${path}.comment`);
    if (!Array.isArray(entry.locations))
      fail(`${path}.locations`, '数组', 'an array');
    entry.locations.forEach((location, locationIndex) => {
      const locationPath = `${path}.locations.${locationIndex}`;
      const item = record(location, locationPath);
      exactKeys(item, ['line', 'column'], locationPath);
      integer(item.line, `${locationPath}.line`, 1);
      integer(item.column, `${locationPath}.column`, 0);
    });
  });
  return value as ExtractedFile;
}

export function parseLocaleFile(value: unknown): LocaleFileV1 {
  const root = record(value, 'locale');
  exactKeys(root, ['version', 'locale', 'messages'], 'locale');
  exactVersion(root, 'locale', 1);
  const locale = record(root.locale, 'locale.locale');
  exactKeys(locale, ['value', 'label'], 'locale.locale');
  string(locale.value, 'locale.locale.value');
  string(locale.label, 'locale.locale.label');
  translations(root.messages, 'locale.messages');
  return value as LocaleFileV1;
}

function translations(value: unknown, path: string): void {
  const entries = record(value, path);
  for (const [locale, translation] of Object.entries(entries)) {
    if (typeof translation !== 'string' && translation !== null) {
      fail(`${path}.${locale}`, '字符串或 null', 'a string or null');
    }
  }
}

function exactKeys(
  value: Record<string, unknown>,
  expected: readonly string[],
  path: string,
): void {
  const allowed = new Set(expected);
  const unknown = Object.keys(value).find((key) => !allowed.has(key));
  if (unknown) {
    throw new AiI18nSchemaError(
      `${path}.${unknown} 不属于 schema 定义字段。`,
      `${path}.${unknown} is not part of the schema`,
    );
  }
}

function exactVersion(
  value: Record<string, unknown>,
  schema: string,
  expected: number,
): void {
  if (value.version !== expected) {
    throw new AiI18nSchemaError(
      `${schema} schema 版本必须为 ${expected}；实际收到 ${String(value.version)}。`,
      `${schema} schema version must be ${expected}; received ${String(value.version)}`,
    );
  }
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    fail(path, '对象', 'an object');
  }
  return value as Record<string, unknown>;
}

function string(value: unknown, path: string): asserts value is string {
  if (typeof value !== 'string') fail(path, '字符串', 'a string');
}

function integer(value: unknown, path: string, minimum: number): void {
  if (!Number.isInteger(value) || (value as number) < minimum) {
    fail(path, `>= ${minimum} 的整数`, `an integer >= ${minimum}`);
  }
}

function fail(path: string, expectedZh: string, expectedEn: string): never {
  throw new AiI18nSchemaError(
    `${path} 必须是${expectedZh}。`,
    `${path} must be ${expectedEn}`,
  );
}
