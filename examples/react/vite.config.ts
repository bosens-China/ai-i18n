import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import UnoCSS from 'unocss/vite';
import { aiI18n } from '@ai-i18n/vite';
import { aiI18nReview } from '@ai-i18n/review';
import react from '@vitejs/plugin-react';

const mode = process.env.AI_I18N_BENCHMARK ?? '';

export default defineConfig({
  resolve: {
    dedupe: ['react', 'react-dom'],
    tsconfigPaths: true,
  },
  plugins: [
    mode !== 'benchmark-off' && aiI18n(),
    !mode.startsWith('benchmark-') && aiI18nReview({ printUrl: false }),
    react(),
    UnoCSS({
      configFile: fileURLToPath(new URL('./uno.config.ts', import.meta.url)),
    }),
  ],
});
