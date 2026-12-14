declare module 'virtual:ai-i18n' {
  import type { I18nRuntime } from '@ai-i18n/vite';

  export const t: I18nRuntime['t'];
  export const setLang: I18nRuntime['setLang'];
  export const getLang: I18nRuntime['getLang'];
  export const getLangs: I18nRuntime['getLangs'];
  export const getLangLoadState: I18nRuntime['getLangLoadState'];
  export const subscribe: I18nRuntime['subscribe'];

  global {
    /**
     * 编译宏：标记可静态提取的文案对象或数组，无需 import。
     * Compile-time macro: marks a statically extractable message object or array; no import is needed.
     */
    const defineI18nMessages: <T>(messages: T) => T;
  }
}
