import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import sirv from 'sirv';
import {
  createReviewApiMiddleware,
  resolveAiI18nReviewService,
} from '@ai-i18n/vite/review-protocol';

export interface AiI18nReviewOptions {
  /** 独立审校页面的同源路径，默认 /__ai-i18n/。 */
  base?: string;
  /** TLS 卸载或反向代理后的外部 HTTP(S) Origin。 */
  origin?: string;
  printUrl?: boolean;
}

export function aiI18nReview(options: AiI18nReviewOptions = {}): Plugin {
  const rawBase = options.base ?? '/__ai-i18n/';
  const path = '/' + rawBase.split('/').filter(Boolean).join('/');
  if (
    /^(?:[a-z][a-z\d+.-]*:|\/\/)/iu.test(rawBase) ||
    path === '/' ||
    /[?#\\\s]/u.test(path) ||
    new URL(path, 'http://localhost').pathname !== path
  )
    throw new TypeError(
      '[ai-i18n] 审校 base 必须是非根的同源 URL 路径。 / Review base must be a non-root same-origin URL path.',
    );
  const base = `${path}/`;
  return {
    name: 'ai-i18n:review',
    apply: 'serve',
    configureServer(server) {
      const service = resolveAiI18nReviewService(server);
      server.middlewares.use(
        createReviewApiMiddleware(service, {
          base: `${base}api`,
          origin: options.origin,
        }),
      );
      const assets = sirv(
        fileURLToPath(new URL('../dist/ui/', import.meta.url)),
        // dev 模式逐次读取磁盘：重新构建审校页后无需重启开发服务器。
        { dev: true, etag: true },
      );
      server.middlewares.use((request, response, next) => {
        const url = request.url ?? '';
        if (url.split('?', 1)[0] === path) {
          response.writeHead(302, { Location: base });
          response.end();
          return;
        }
        // Connect 的挂载还会匹配点号边界；只将路径段内的请求交给静态服务。
        if (!url.startsWith(base)) return next();
        request.url = url.slice(path.length);
        assets(request, response, () => {
          response.writeHead(404);
          response.end();
        });
      });
      if (options.printUrl !== false)
        server.httpServer?.once('listening', () => {
          // Vite 在 listening 事件后填充 resolvedUrls，其中包含实际分配的端口。
          setImmediate(() => {
            const address =
              options.origin ??
              server.resolvedUrls?.local[0] ??
              server.resolvedUrls?.network[0];
            if (address)
              server.config.logger.info(
                `[ai-i18n] 翻译审校 / Translation review: ${new URL(base, address).href}`,
              );
          });
        });
    },
  };
}
