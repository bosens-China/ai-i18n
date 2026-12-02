import { defineConfig } from '@ai-i18n/vite/config';
export default defineConfig({
  sourceLang: 'zh-CN',
  failOnMissingTranslations: true,
  defaultLang: 'en-US',
  locales: [
    { value: 'zh-CN', label: '中文' },
    { value: 'en-US', label: 'English' },
    { value: 'ja-JP', label: '日本語' },
  ],
  autoImport: false,
});
