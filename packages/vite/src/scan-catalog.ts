import fs from 'node:fs/promises';
import path from 'node:path';
import type { ViteDevServer } from 'vite';
import { diagnosticMessage } from '@ai-i18n/analyzer';
import { ProjectState } from './project-state.js';
import type { AiI18nPluginApi } from './plugin-api.js';
import { scanEntries, walkScanGraph } from './scan-graph.js';
import { summarizeRepository } from './repository-coverage.js';

export type ScanResult = Awaited<ReturnType<typeof scanCatalog>>;

export function ensureScan(
  server: ViteDevServer,
  api: AiI18nPluginApi,
  entries?: readonly string[],
  useAdapter = true,
): Promise<ScanResult> {
  if (api.scanPending) return api.scanPending;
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
    const versions = new Map<string, string>();
    async function version(file: string) {
      const stat = await fs
        .stat(file, { bigint: true })
        .catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
      return stat ? `${stat.ino}:${stat.size}:${stat.mtimeNs}` : '';
    }
    const ids = await walkScanGraph(server, entryFiles, async (file) => {
      if (!versions.has(file)) versions.set(file, await version(file));
    });
    await api.settleTransforms();
    state.finishAnalysis();
    state.retain(ids);
    const warnings = [...state.modules.values()].flatMap(
      (item) => item.warnings,
    );
    if (warnings.length) {
      const details = warnings
        .map(
          (item) => `${item.file}:${item.line}:${item.column} ${item.message}`,
        )
        .join('\n');
      throw new Error(
        diagnosticMessage(
          `[ai-i18n] 扫描存在提取诊断：\n${details}`,
          `[ai-i18n] Extraction diagnostics during scan:\n${details}`,
        ),
      );
    }
    // 只验证本轮消费的文件，避免扫描无关的工作区目录。
    for (const [file, before] of versions) {
      if ((await version(file)) !== before)
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 扫描时文件已更改，请重试：${file}`,
            `[ai-i18n] File changed during scan. Retry: ${file}`,
          ),
        );
    }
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
