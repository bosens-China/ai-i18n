import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import sirv from 'sirv';
import {
  createReviewApiMiddleware,
  diagnosticMessage,
  resolveAiI18nReviewService,
} from '@ai-i18n/vite/review-protocol';

/**
 * `aiI18nReview()` 审校插件选项。
 * Options for the `aiI18nReview()` Vite dev server plugin.
 */
export interface AiI18nReviewOptions {
  /**
   * 独立审校页面的非根同源 URL 路径。
   * Non-root same-origin URL path hosting the standalone translation review UI.
   * @default '/__ai-i18n/'
   */
  base?: string;
  /**
   * TLS 卸载或反向代理后对外暴露的 HTTP(S) Origin，用于同源校验与终端提示地址拼接。
   * External HTTP(S) origin behind TLS termination or a reverse proxy, used for same-origin checks and printed URLs.
   * @default undefined
   */
  origin?: string;
  /**
   * 是否在开发服务器启动后于终端打印审校页面地址；设为 `false` 仅隐藏提示，不关闭服务。
   * Whether to print the review UI URL in the terminal on dev server startup; setting `false` only hides the log.
   * @default true
   */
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
      diagnosticMessage(
        '[ai-i18n] 审校 base 必须是非根的同源 URL 路径。',
        '[ai-i18n] Review base must be a non-root same-origin URL path.',
      ),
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
          allowedHosts:
            server.config.server.allowedHosts === true
              ? undefined
              : server.config.server.allowedHosts,
        }),
      );
      const assets = sirv(
        fileURLToPath(new URL('../dist/ui/', import.meta.url)),
        // dev 模式逐次读取磁盘：重新构建审校页后无需重启开发服务器。
        {
          dev: true,
          etag: true,
          setHeaders(response) {
            response.setHeader('X-Frame-Options', 'DENY');
            response.setHeader(
              'Content-Security-Policy',
              "frame-ancestors 'none'",
            );
            response.setHeader('X-Content-Type-Options', 'nosniff');
          },
        },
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
            if (address) {
              const reviewUrl = new URL(base, address).href;
              server.config.logger.info(
                diagnosticMessage(
                  `[ai-i18n] 翻译审校：${reviewUrl}`,
                  `[ai-i18n] Translation review: ${reviewUrl}`,
                ),
              );
            }
          });
        });
    },
  };
}
