import path from 'node:path';
import fs from 'node:fs/promises';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import lockfile from 'proper-lockfile';
import { localePath } from './file-store-paths.js';
import { writeProtocolJson } from './file-store-io.js';
import { readJson } from './json-files.js';

export type Messages = Record<string, string>;

export function validateMessages(value: unknown, name: string): Messages {
  const prototype =
    value && typeof value === 'object' ? Object.getPrototypeOf(value) : null;
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    (prototype !== Object.prototype && prototype !== null) ||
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

export async function withLocaleWriteLock<T>(
  directory: string,
  locale: string,
  task: () => Promise<T>,
): Promise<T> {
  const file = localePath(directory, locale);
  const folder = path.dirname(file);
  await fs.mkdir(folder, { recursive: true });
  // CLI、Review 和适配器共用同一把锁，两个译文层一起读取和更新。
  const key = path.join(await fs.realpath(folder), `.${path.basename(file)}`);
  const release = await lockfile
    .lock(key, {
      realpath: false,
      retries: { retries: 60, factor: 1.5, minTimeout: 20, maxTimeout: 250 },
    })
    .catch((cause: unknown) => {
      throw new Error(
        diagnosticMessage(
          `[ai-i18n] 无法锁定“${file}”以写入译文，请重试。`,
          `[ai-i18n] Could not lock "${file}" for translation changes. Try again.`,
        ),
        { cause },
      );
    });
  try {
    return await task();
  } finally {
    await release();
  }
}

export interface WriteLocaleOptions {
  /** 调用方已在当前写锁内校验过目标文件时跳过重复解析。 */
  validated?: boolean;
}

export async function writeLocale(
  directory: string,
  locale: string,
  messages: Messages,
  manual = false,
  options?: WriteLocaleOptions,
): Promise<void> {
  const file = localePath(directory, locale, manual);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await writeProtocolJson(file, messages, {
    skipValidation: options?.validated,
  });
}
