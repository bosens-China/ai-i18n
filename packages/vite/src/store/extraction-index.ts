import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { writeFile } from 'atomically';
import type { ExtractedFile } from '@ai-i18n/core';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { canonicalPath, repositoryRoot } from './repository-paths.js';
import { readJson, readText, stableJson } from './json-files.js';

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
    const canonicalRoot = canonicalPath(root);
    const repository = repositoryRoot(canonicalRoot);
    const app =
      path.relative(repository, canonicalRoot).split(path.sep).join('/') || '.';
    const hash = createHash('sha256').update(app).digest('hex').slice(0, 24);
    this.filename = path.join(
      repository,
      'node_modules',
      '.cache',
      'ai-i18n',
      `${hash}.json`,
    );
  }

  async loadOptional(): Promise<Locations | undefined> {
    const value = await readJson(this.filename);
    if (value === undefined) return undefined;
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
          '[ai-i18n] 位置索引无效，请重新运行 scan --json 扫描。',
          '[ai-i18n] Invalid location index. Run `scan --json` again.',
        ),
      );
    return value as Locations;
  }

  async load(): Promise<Locations> {
    const value = await this.loadOptional();
    if (value === undefined)
      throw new Error(
        diagnosticMessage(
          '[ai-i18n] 未找到位置索引，请先运行 use-ai-i18n-cli 的 scan --json 扫描应用。',
          '[ai-i18n] Location index missing. Run `scan --json` via use-ai-i18n-cli first.',
        ),
      );
    return value;
  }

  async write(files: readonly ExtractedFile[]): Promise<void> {
    await fs.mkdir(path.dirname(this.filename), { recursive: true });
    // 位置索引是可重建缓存，直接原子覆盖，避免损坏的旧缓存阻塞后续 scan/build。
    const content = stableJson(indexLocations(files));
    const current = await readText(this.filename);
    if (current === content) return;
    await writeFile(this.filename, content, {
      encoding: 'utf8',
      chown: false,
      mode: false,
    });
  }
}
