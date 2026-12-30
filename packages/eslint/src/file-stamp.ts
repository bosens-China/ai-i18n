import fs from 'node:fs';

/** 读取文件轻量时间戳指纹，用于缓存失效比对；非普通文件或不可访问时返回 null。 */
export function readFileStamp(filename: string): string | null {
  try {
    const stat = fs.statSync(filename);
    return stat.isFile()
      ? `${stat.mtimeMs}:${stat.ctimeMs}:${stat.size}`
      : null;
  } catch {
    return null;
  }
}
