import { fileURLToPath } from 'node:url';
import { aiI18n } from '@ai-i18n/vite';
import { aiI18nReview } from '@ai-i18n/review';
import { defineConfig } from 'vite';
import UnoCSS from 'unocss/vite';
import vue from '@vitejs/plugin-vue';

const mode = process.env.AI_I18N_BENCHMARK ?? '';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    mode !== 'benchmark-off' && aiI18n(),
    !mode.startsWith('benchmark-') && aiI18nReview({ printUrl: false }),
    vue(),
    UnoCSS({
      configFile: fileURLToPath(new URL('./uno.config.ts', import.meta.url)),
    }),
  ],
});
