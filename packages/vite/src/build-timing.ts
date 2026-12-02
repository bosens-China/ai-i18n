import type { ResolvedConfig } from 'vite';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';

export function buildTiming(config: () => ResolvedConfig | undefined) {
  let started = 0;
  let previous = 0;
  return {
    start() {
      started = previous = performance.now();
    },
    stage(zh: string, en: string) {
      if (process.env.DEBUG?.split(/[\s,]+/u).includes('ai-i18n')) {
        const now = performance.now();
        config()?.logger.info(
          `[ai-i18n] ${diagnosticMessage(zh, en)} ${(now - previous).toFixed(1)} ms`,
        );
        previous = now;
      }
    },
    summary(translated: number, total: number) {
      config()?.logger.info(
        `[ai-i18n] ${diagnosticMessage('构建译文覆盖率', 'Build translation coverage')}: ${translated}/${total} · ${(performance.now() - started).toFixed(0)} ms`,
      );
    },
  };
}
