import fs from 'node:fs/promises';
import path from 'node:path';
import type { ViteDevServer } from 'vite';
import { diagnosticMessage } from '@ai-i18n/analyzer';
import { ProjectState } from '../state/project-state.js';
import type { AiI18nPluginApi } from '../plugin/api.js';
import { assertScanDiagnostics, scanEntries, walkScanGraph } from './graph.js';
import { summarizeRepository } from '../store/repository-coverage.js';

export type ScanResult = Awaited<ReturnType<typeof scanCatalog>>;

export function ensureScan(
  server: ViteDevServer,
  api: AiI18nPluginApi,
  entries?: readonly string[],
  useAdapter = true,
): Promise<ScanResult> {
  if (api.scanPending) return api.scanPending as Promise<ScanResult>;
  const task = scanCatalog(server, api, entries, useAdapter).finally(() => {
    api.scanPending = undefined;
  });
  api.scanPending = task;
  return task;
}

async function scanCatalog(
  server: ViteDevServer,
  api: AiI18nPluginApi,
  entries: readonly string[] | undefined,
  useAdapter: boolean,
) {
  await api.ready();
  const entryFiles = await Promise.all(
    scanEntries(server.config, entries).map((file) => fs.realpath(file)),
  );
  const previous = api.state();
  const graph = server.environments.client!.moduleGraph;
  api.scanning = true;
  try {
    await api.settleTransforms(() =>
      api.replaceState(new ProjectState(server.config.root, api.options, true)),
    );
    graph.invalidateAll();
    const state = api.state();
    const versionTasks = new Map<string, Promise<string>>();
    async function version(file: string) {
      const stat = await fs
        .stat(file, { bigint: true })
        .catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
      return stat ? `${stat.ino}:${stat.size}:${stat.mtimeNs}` : '';
    }
    const ids = await walkScanGraph(server, entryFiles, async (file) => {
      // 并发扫描中对同一文件去重，只记录首次访问前的版本快照。
      let task = versionTasks.get(file);
      if (!task) {
        task = version(file);
        versionTasks.set(file, task);
      }
      await task;
    });
    await api.settleTransforms();
    state.finishAnalysis();
    state.retain(ids);
    assertScanDiagnostics(state.modules.values());
    // 并行验证本轮消费的文件版本，避免扫描无关的工作区目录或串行等待 stat。
    const changedFiles = await Promise.all(
      [...versionTasks].map(async ([file, beforeTask]) =>
        (await version(file)) !== (await beforeTask) ? file : null,
      ),
    );
    const changed = changedFiles.find((file) => file !== null);
    if (changed)
      throw new Error(
        diagnosticMessage(
          `[ai-i18n] 扫描时文件已更改，请重试：${changed}`,
          `[ai-i18n] File changed during scan. Retry: ${changed}`,
        ),
      );
    const files = Object.values(state.snapshot().extracted);
    const store = api.store().repository;
    const prepared = await store.prepare(
      files,
      api.options.sourceLang,
      api.options.locales.map((l) => l.value),
      useAdapter ? api.adapter : undefined,
    );
    await store.index.write(files);
    api.scanned = true;
    return {
      root: state.root,
      i18n_directory: store.directory,
      mode: server.config.mode,
      entries: entryFiles.map((file) =>
        path.relative(state.root, file).split(path.sep).join('/'),
      ),
      reused: false,
      ...summarizeRepository(prepared),
    };
  } catch (error) {
    await api.settleTransforms(() => api.replaceState(previous));
    throw error;
  } finally {
    api.scanning = false;
    graph.invalidateAll();
  }
}
