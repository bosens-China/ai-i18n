import {
  parseProtocolJson,
  DuplicateJsonKeyError,
} from '@ai-i18n/core/internal/files';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { writeFile } from 'atomically';
import { readText, stableJson } from './json-files.js';

export interface WriteProtocolJsonOptions {
  /** 调用方已校验现有文件时跳过重复解析，仍保留同内容跳过写盘。 */
  skipValidation?: boolean;
}

export async function writeProtocolJson(
  file: string,
  value: unknown,
  options?: WriteProtocolJsonOptions,
): Promise<string | undefined> {
  const content = stableJson(value);
  try {
    const current = await readText(file);
    if (current === content) return undefined;
    if (current !== undefined && !options?.skipValidation)
      parseProtocolJson(current, file);
    await writeFile(file, content, {
      encoding: 'utf8',
      chown: false,
      mode: false,
    });
    return content;
  } catch (error) {
    if (error instanceof DuplicateJsonKeyError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      diagnosticMessage(
        `[ai-i18n] 写入协议文件“${file}”失败：${message}`,
        `[ai-i18n] Failed to write protocol file "${file}": ${message}`,
      ),
      { cause: error },
    );
  }
}
