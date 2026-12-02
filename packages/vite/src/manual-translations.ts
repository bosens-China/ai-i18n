import path from 'node:path';
import fs from 'node:fs/promises';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { localePath } from './file-store-paths.js';
import { writeProtocolJson } from './file-store-io.js';
import { readJson } from './json-files.js';

export type Messages = Record<string, string>;

export function validateMessages(value: unknown, name: string): Messages {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.values(value).some((item) => typeof item !== 'string')
  ) {
    throw new TypeError(
      diagnosticMessage(
        `[ai-i18n] “${name}”必须是字符串字典。`,
        `[ai-i18n] "${name}" must be a dictionary of strings.`,
      ),
    );
  }
  return Object.assign(Object.create(null) as Messages, value);
}

export async function readLocale(
  directory: string,
  locale: string,
  manual = false,
): Promise<Messages> {
  const file = localePath(directory, locale, manual);
  const value = await readJson(file);
  return validateMessages(value === undefined ? {} : value, file);
}

export async function readLocaleLayers(directory: string, locale: string) {
  const [base, manual] = await Promise.all([
    readLocale(directory, locale),
    readLocale(directory, locale, true),
  ]);
  return { base, manual, merged: { ...base, ...manual } };
}

export async function writeLocale(
  directory: string,
  locale: string,
  messages: Messages,
  manual = false,
): Promise<void> {
  const file = localePath(directory, locale, manual);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await writeProtocolJson(file, messages);
}
