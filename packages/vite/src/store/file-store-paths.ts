import path from 'node:path';

export function localePath(
  directory: string,
  locale: string,
  manual = false,
): string {
  return path.join(
    directory,
    'locales',
    `${encodeURIComponent(locale)}${manual ? '.manual' : ''}.json`,
  );
}
