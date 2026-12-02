import { defineConfig } from '@ai-i18n/vite/config';
export default defineConfig({
  sourceLang: 'zh-CN',
  failOnMissingTranslations: true,
  locales: [
    { value: 'zh-CN', label: '中文' },
    { value: 'en-US', label: 'English' },
  ],
  autoImport: true,
});
