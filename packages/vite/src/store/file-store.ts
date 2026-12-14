import fs from 'node:fs';
import path from 'node:path';
import { localePath } from './file-store-paths.js';
import type { FileStoreOptions } from './file-store-types.js';
import { readLocaleLayers } from './manual-translations.js';
import { RepositoryStore } from './repository-store.js';

export class FileStore {
  readonly directory: string;
  readonly repository: RepositoryStore;

  constructor(private readonly options: FileStoreOptions) {
    this.repository = new RepositoryStore(options.root, options.directory);
    this.directory = this.repository.directory;
  }

  async loadGeneratedLocale(locale: string): Promise<Record<string, string>> {
    return (await readLocaleLayers(this.directory, locale)).merged;
  }

  managedLocale(file: string): string | undefined {
    const name = path.resolve(file);
    return this.options.locales.find(
      ({ value }) =>
        value !== this.options.sourceLang &&
        [false, true].some(
          (manual) => localePath(this.directory, value, manual) === name,
        ),
    )?.value;
  }
  manages(file: string): boolean {
    return this.managedLocale(file) !== undefined;
  }
  devWatchTargets(): string[] {
    const localesDir = path.join(this.directory, 'locales');
    // locales 目录首次启动时可能尚未创建；若上级 i18n 目录已存在则一并监听，便于新建译文即时触发 HMR。
    if (!fs.existsSync(localesDir) && fs.existsSync(this.directory)) {
      return [this.directory, localesDir];
    }
    return [localesDir];
  }
  watchFiles(): string[] {
    return this.options.locales
      .filter(({ value }) => value !== this.options.sourceLang)
      .flatMap(({ value }) => [
        localePath(this.directory, value),
        localePath(this.directory, value, true),
      ]);
  }
  async close(): Promise<void> {}
}
