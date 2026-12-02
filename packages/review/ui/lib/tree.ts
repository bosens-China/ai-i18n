import type { ReviewEntry } from '@ai-i18n/vite/review-protocol';

export interface ParsedLocation {
  file: string;
  line?: number;
  column?: number;
}

export interface TreeNode {
  type: 'dir' | 'file';
  name: string;
  path: string;
  totalCount: number;
  missingCount: number;
  children: TreeNode[];
}

const LOCATION_RE = /^(.*):(\d+):(\d+)$/u;

/** 解析 "relativePath:line:column" 格式的源码位置。 */
export function parseLocation(location: string): ParsedLocation {
  const match = LOCATION_RE.exec(location);
  if (!match) return { file: location };
  return {
    file: match[1]!,
    line: Number(match[2]),
    column: Number(match[3]),
  };
}

export function isEntryMissing(entry: ReviewEntry): boolean {
  return entry.base === null && entry.manual === null;
}

export function isEntryManual(entry: ReviewEntry): boolean {
  return entry.manual !== null;
}

export function getEntryFiles(entry: {
  locations: readonly string[];
}): string[] {
  const files: string[] = [];
  const seen = new Set<string>();
  for (const location of entry.locations) {
    const { file } = parseLocation(location);
    if (!seen.has(file)) {
      seen.add(file);
      files.push(file);
    }
  }
  return files;
}

export function getEntryLinesForFile(
  entry: { locations: readonly string[] },
  file: string,
): number[] {
  const lines = new Set<number>();
  for (const location of entry.locations) {
    const parsed = parseLocation(location);
    if (parsed.file === file && parsed.line !== undefined) {
      lines.add(parsed.line);
    }
  }
  return [...lines].sort((a, b) => a - b);
}

interface MutableDirNode {
  name: string;
  path: string;
  dirs: Map<string, MutableDirNode>;
  files: Map<
    string,
    { path: string; totalCount: number; missingCount: number }
  >;
}

function finalizeDir(dir: MutableDirNode): TreeNode[] {
  const dirNodes: TreeNode[] = [...dir.dirs.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((childDir) => {
      const children = finalizeDir(childDir);
      let totalCount = 0;
      let missingCount = 0;
      for (const child of children) {
        totalCount += child.totalCount;
        missingCount += child.missingCount;
      }
      return {
        type: 'dir',
        name: childDir.name,
        path: childDir.path,
        totalCount,
        missingCount,
        children,
      };
    });

  const fileNodes: TreeNode[] = [...dir.files.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, info]) => ({
      type: 'file',
      name,
      path: info.path,
      totalCount: info.totalCount,
      missingCount: info.missingCount,
      children: [],
    }));

  return [...dirNodes, ...fileNodes];
}

/** 根据文案的 locations 构建嵌套目录树，并聚合每个文件与目录的缺译计数。 */
export function buildFileTree<T extends { locations: readonly string[] }>(
  entries: readonly T[],
  missingWeight: (entry: T) => number,
): TreeNode[] {
  const fileStats = new Map<
    string,
    { totalCount: number; missingCount: number }
  >();

  for (const entry of entries) {
    const missing = missingWeight(entry);
    for (const file of getEntryFiles(entry)) {
      const stat = fileStats.get(file) ?? { totalCount: 0, missingCount: 0 };
      stat.totalCount += 1;
      stat.missingCount += missing;
      fileStats.set(file, stat);
    }
  }

  const root: MutableDirNode = {
    name: '',
    path: '',
    dirs: new Map(),
    files: new Map(),
  };

  for (const [filePath, stat] of fileStats) {
    const parts = filePath.split('/').filter(Boolean);
    if (!parts.length) continue;
    let current = root;
    for (let index = 0; index < parts.length - 1; index += 1) {
      const segment = parts[index]!;
      const nextPath = current.path ? `${current.path}/${segment}` : segment;
      let child = current.dirs.get(segment);
      if (!child) {
        child = {
          name: segment,
          path: nextPath,
          dirs: new Map(),
          files: new Map(),
        };
        current.dirs.set(segment, child);
      }
      current = child;
    }
    const fileName = parts[parts.length - 1]!;
    current.files.set(fileName, {
      path: filePath,
      totalCount: stat.totalCount,
      missingCount: stat.missingCount,
    });
  }

  return finalizeDir(root);
}
