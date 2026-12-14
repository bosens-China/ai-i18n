export function localePacketFile(
  locale: string,
  group: string,
  hash?: string,
): string {
  const suffix = hash ? `.${hash}` : '';
  return `${encodeURIComponent(locale)}/${group}${suffix}.json`;
}

export function localePacketUrl(
  locale: string,
  group: string,
  hash?: string,
): string {
  // URL 服务会解码一层；磁盘文件名本身可能包含百分号编码。
  return localePacketFile(locale, group, hash)
    .split('/')
    .map(encodeURIComponent)
    .join('/');
}
