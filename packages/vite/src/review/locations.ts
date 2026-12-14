import fs from 'node:fs/promises';
import path from 'node:path';
import { normalizePath, type ViteDevServer } from 'vite';
import type { AiI18nPluginApi } from '../plugin/api.js';
import { indexLocations } from '../store/extraction-index.js';
import { fileExists } from '../store/json-files.js';
import {
  assertScanDiagnostics,
  scanEntries,
  walkScanGraph,
} from '../scan/graph.js';

export function locationFile(location: string): string {
  return location.replace(/:\d+:\d+$/u, '');
}

export async function reviewLocations(
  api: AiI18nPluginApi,
  excluded: ReadonlySet<string>,
) {
  const { extracted, seen } = api.state().snapshot();
  const locations = new Map(
    Object.entries(
      indexLocations(
        Object.values(extracted).filter((file) => !excluded.has(file.source)),
      ),
    ),
  );
  const seenFiles = new Set(seen);
  const index = api.store().repository.index;
  // 未访问过的页面沿用上轮扫描位置；已访问的文件以本次 Dev 提取为准。
  if (await fileExists(index.filename)) {
    for (const [key, values] of Object.entries(await index.load())) {
      const unseen = values.filter(
        (value) => !seenFiles.has(locationFile(value)),
      );
      if (unseen.length)
        locations.set(key, [...(locations.get(key) ?? []), ...unseen]);
    }
  }
  return locations;
}

export async function refreshReviewFiles(
  server: ViteDevServer,
  api: AiI18nPluginApi,
  locations: readonly string[],
) {
  const client = server.environments.client!;
  for (const file of new Set(locations.map(locationFile))) {
    const absolute = path.resolve(server.config.root, file);
    if (!(await fileExists(absolute))) {
      await api.runStateTask(() => api.state().remove(absolute));
      continue;
    }
    for (const node of client.moduleGraph.getModulesByFile(absolute) ?? [])
      client.moduleGraph.invalidateModule(node);
    if (file.endsWith('.html'))
      await server.transformIndexHtml(
        '/' + file,
        await fs.readFile(absolute, 'utf8'),
      );
    else await client.transformRequest(`/@fs/${normalizePath(absolute)}`);
  }
}

export async function scanReviewLocations(
  server: ViteDevServer,
  api: AiI18nPluginApi,
) {
  // 在当前应用的 client 环境遍历入口，仅刷新位置索引，保留运行中的语言与适配器状态。
  server.environments.client!.moduleGraph.invalidateAll();
  // 解析真实路径以与 ProjectState.root 对齐，避免符号链接根目录导致入口匹配失败。
  const entryFiles = await Promise.all(
    scanEntries(server.config).map((file) => fs.realpath(file)),
  );
  const ids = await walkScanGraph(server, entryFiles);
  await api.settleTransforms();
  return api.runStateTask(async () => {
    const state = api.state();
    const reachable = new Set([...ids].map((id) => state.normalizeId(id)));
    assertScanDiagnostics(
      [...state.modules]
        .filter(([file]) => reachable.has(file))
        .map(([, module]) => module),
    );
    const { extracted, seen } = state.snapshot();
    const files = Object.values(extracted).filter((file) =>
      reachable.has(file.source),
    );
    await api.store().repository.index.write(files);
    // 已离开入口图的模块可能仍被其他开发页面使用，只从审校视图排除它们。
    return new Set(seen.filter((file) => !reachable.has(file)));
  });
}
