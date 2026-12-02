import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { ExtractedFile } from '@ai-i18n/core';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { repositoryRoot } from './repository-paths.js';
import { writeProtocolJson } from './file-store-io.js';
import { readJson } from './json-files.js';

export type Locations = Record<string, string[]>;

export function indexLocations(files: readonly ExtractedFile[]): Locations {
  const entries = new Map<string, Set<string>>();
  for (const file of files) {
    for (const message of file.messages) {
      const locations = entries.get(message.id) ?? new Set<string>();
      for (const { line, column } of message.locations)
        locations.add(`${file.source}:${line}:${column}`);
      entries.set(message.id, locations);
    }
  }
  return Object.fromEntries(
    [...entries].map(([key, locations]) => [key, [...locations].sort()]),
  );
}

export class ExtractionIndex {
  readonly filename: string;

  constructor(root: string) {
    const repository = repositoryRoot(root);
    const app =
      path.relative(repository, path.resolve(root)).split(path.sep).join('/') ||
      '.';
    const hash = createHash('sha256').update(app).digest('hex').slice(0, 24);
    this.filename = path.join(
      repository,
      'node_modules',
      '.cache',
      'ai-i18n',
      `${hash}.json`,
    );
  }

  async load(): Promise<Locations> {
    const value = await readJson(this.filename);
    if (value === undefined)
      throw new Error(
        diagnosticMessage(
          '[ai-i18n] 未找到位置索引，请先使用 Agent Skill 扫描应用。',
          '[ai-i18n] Location index missing. Use the Agent Skill to scan the app first.',
        ),
      );
    if (
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      Object.values(value).some(
        (list) =>
          !Array.isArray(list) ||
          list.some((s) => typeof s !== 'string' || !/^.+:\d+:\d+$/u.test(s)),
      )
    )
      throw new Error(
        diagnosticMessage(
          '[ai-i18n] 位置索引无效，请重新扫描。',
          '[ai-i18n] Invalid location index. Scan again.',
        ),
      );
    return value as Locations;
  }

  async write(files: readonly ExtractedFile[]): Promise<void> {
    await fs.mkdir(path.dirname(this.filename), { recursive: true });
    await writeProtocolJson(this.filename, indexLocations(files));
  }
}
