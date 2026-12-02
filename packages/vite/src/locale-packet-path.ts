export function localePacketFile(locale: string, group: string): string {
  return `${encodeURIComponent(locale)}/${group}.json`;
}

export function localePacketUrl(locale: string, group: string): string {
  // URL 服务会解码一层；磁盘文件名本身可能包含百分号编码。
  return localePacketFile(locale, group)
    .split('/')
    .map(encodeURIComponent)
    .join('/');
}
