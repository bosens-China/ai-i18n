import type { PreparedRepository } from './repository-store.js';

export function summarizeRepository({
  files,
  catalog,
  translations,
}: PreparedRepository) {
  return {
    file_count: files.length,
    message_count: catalog.messages.length,
    locales: [...translations].map(([locale, values]) => {
      const translated = catalog.messages.filter(({ key }) =>
        Object.hasOwn(values, key),
      ).length;
      return {
        locale,
        translated,
        missing: catalog.messages.length - translated,
      };
    }),
  };
}
