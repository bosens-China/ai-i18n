import type { ViteDevServer } from 'vite';
import type { ReviewService } from '@ai-i18n/core';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { aiI18nPluginApi, type AiI18nPluginApi } from './plugin/api.js';
import { createRepositoryReviewService } from './review/service.js';

export { diagnosticMessage } from '@ai-i18n/core/diagnostics';
export {
  createReviewApiMiddleware,
  type ReviewApiOptions,
} from './review/middleware.js';
export type {
  ReviewEntry,
  ReviewMutationInput,
  ReviewService,
  ReviewSnapshot,
} from '@ai-i18n/core';

const services = new WeakMap<AiI18nPluginApi, ReviewService>();

export function resolveAiI18nReviewService(
  server: ViteDevServer,
): ReviewService {
  const candidates = server.config.plugins
    .map(aiI18nPluginApi)
    .filter((api) => api !== undefined);
  if (candidates.length !== 1)
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] 审校协议需要在 Vite plugins 中注册且只注册一个 aiI18n()。',
        '[ai-i18n] Review requires exactly one aiI18n() instance in Vite plugins.',
      ),
    );
  const api = candidates[0]!;
  const existing = services.get(api);
  if (existing) return existing;
  const service = createRepositoryReviewService(server, api);
  services.set(api, service);
  return service;
}
