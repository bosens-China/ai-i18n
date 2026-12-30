import { isIP } from 'node:net';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect } from 'vite';
import type { ReviewService } from '@ai-i18n/core';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { DuplicateJsonKeyError } from '@ai-i18n/core/internal/files';
import { assertMutation, assertUpdate, ReviewProblem } from './validation.js';

function sendJson(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

function parseUrlOrigin(raw: string): string | undefined {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
    return parsed.origin;
  } catch {
    return;
  }
}

function isAllowedHost(
  hostname: string,
  allowedHosts: readonly string[] | undefined,
): boolean {
  const bare = hostname.toLowerCase().replace(/^\[|\]$|\.$/gu, '');
  if (bare === 'localhost' || bare.endsWith('.localhost') || isIP(bare) !== 0) {
    return true;
  }
  if (!allowedHosts?.length) return false;
  return allowedHosts.some((entry) => {
    const pattern = entry.toLowerCase().replace(/\.$/u, '');
    return pattern.startsWith('.')
      ? bare === pattern.slice(1) || bare.endsWith(pattern)
      : bare === pattern;
  });
}

function assertRequestHostAndOrigin(
  request: IncomingMessage,
  origin: string | undefined,
  allowedHosts: readonly string[] | undefined,
  requireOrigin: boolean,
): void {
  const secure = 'encrypted' in request.socket && request.socket.encrypted;
  const scheme = secure ? 'https' : 'http';
  let expectedOrigin = origin;
  if (!expectedOrigin) {
    const hostHeader = request.headers.host;
    if (!hostHeader) {
      throw new ReviewProblem(
        'SAME_ORIGIN_REQUIRED',
        403,
        '审校接口需要有效的同源 Host。',
        'Review requests require a valid same-origin Host.',
      );
    }
    let hostUrl: URL;
    try {
      hostUrl = new URL(`${scheme}://${hostHeader}`);
    } catch {
      throw new ReviewProblem(
        'SAME_ORIGIN_REQUIRED',
        403,
        '审校接口需要有效的同源 Host。',
        'Review requests require a valid same-origin Host.',
      );
    }
    if (!isAllowedHost(hostUrl.hostname, allowedHosts)) {
      throw new ReviewProblem(
        'SAME_ORIGIN_REQUIRED',
        403,
        '审校接口拒绝不受信任的 Host。',
        'Review requests reject untrusted Host headers.',
      );
    }
    expectedOrigin = hostUrl.origin;
  }
  const fetchSite = request.headers['sec-fetch-site'];
  if (fetchSite === 'cross-site') {
    throw new ReviewProblem(
      'SAME_ORIGIN_REQUIRED',
      403,
      '审校接口拒绝跨站请求。',
      'Review requests reject cross-site access.',
    );
  }
  const requestOrigin = request.headers.origin;
  if (requestOrigin === undefined) {
    if (requireOrigin) {
      throw new ReviewProblem(
        'SAME_ORIGIN_REQUIRED',
        403,
        '审校写入只接受同源请求。',
        'Review writes require a same-origin request.',
      );
    }
    return;
  }
  if (parseUrlOrigin(requestOrigin) !== expectedOrigin) {
    throw new ReviewProblem(
      'SAME_ORIGIN_REQUIRED',
      403,
      requireOrigin ? '审校写入只接受同源请求。' : '审校读取只接受同源请求。',
      requireOrigin
        ? 'Review writes require a same-origin request.'
        : 'Review reads require a same-origin request.',
    );
  }
}

async function readWriteRequest(
  request: IncomingMessage,
  response: ServerResponse,
  allowEmpty: boolean,
  origin?: string,
  allowedHosts?: readonly string[],
): Promise<unknown> {
  assertRequestHostAndOrigin(request, origin, allowedHosts, true);
  if (
    request.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !==
    'application/json'
  ) {
    throw new ReviewProblem(
      'JSON_REQUIRED',
      415,
      '审校写入只接受 JSON 请求。',
      'Review writes require application/json.',
    );
  }
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += buffer.length;
    if (bytes > 64 * 1024) {
      // 先完成 413 响应写出并标记关闭连接，再在 finish 后销毁底层流，避免客户端收到 socket reset。
      response.setHeader('Connection', 'close');
      response.once('finish', () => request.destroy());
      throw new ReviewProblem(
        'BODY_TOO_LARGE',
        413,
        '请求内容超过 64 KiB。',
        'The request body exceeds 64 KiB.',
      );
    }
    chunks.push(buffer);
  }
  if (!bytes && allowEmpty) return;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw new ReviewProblem(
      'INVALID_JSON',
      400,
      '请求内容不是合法 JSON。',
      'The request body is not valid JSON.',
    );
  }
}

export interface ReviewApiOptions {
  /** 完整 API 前缀，默认 /__ai-i18n/api。 */
  base?: string;
  /** 反向代理对外提供审校页面的 HTTP(S) Origin。 */
  origin?: string;
  /** 未配置 origin 时额外允许的 Host 列表（支持 Vite 前导点后缀规则）。 */
  allowedHosts?: readonly string[];
}

function reviewOrigin(origin: string | undefined) {
  if (origin === undefined) return;
  if (!/^https?:\/\/[^/?#@\\\s]+\/?$/iu.test(origin) || !URL.canParse(origin))
    throw new TypeError(
      diagnosticMessage(
        '[ai-i18n] 审校 origin 必须是 HTTP(S) 来源。',
        '[ai-i18n] Review origin must be an HTTP(S) origin.',
      ),
    );
  return new URL(origin).origin;
}

export function createReviewApiMiddleware(
  service: ReviewService,
  options: ReviewApiOptions = {},
): Connect.NextHandleFunction {
  const origin = reviewOrigin(options.origin);
  const path = (options.base ?? '/__ai-i18n/api')
    .split('/')
    .filter(Boolean)
    .join('/');
  const prefix = path ? `/${path}/` : '/';
  return async (request, response, next) => {
    const url = request.url ?? '';
    const pathname = url.split('?', 1)[0]!;
    if (!pathname.startsWith(prefix)) return next();
    const action = pathname.slice(prefix.length);
    try {
      if (!['snapshot', 'scan', 'set', 'remove'].includes(action))
        throw new ReviewProblem(
          'NOT_FOUND',
          404,
          '审校接口不存在。',
          'Unknown review endpoint.',
        );
      const method = action === 'snapshot' ? 'GET' : 'POST';
      if (request.method !== method) {
        response.setHeader('Allow', method);
        throw new ReviewProblem(
          'METHOD_NOT_ALLOWED',
          405,
          '请求方法不受支持。',
          'Unsupported request method.',
        );
      }
      // 移除 Vite 上游 CORS 中间件可能写入的跨源头，防止审校快照被第三方页面读取。
      response.removeHeader('Access-Control-Allow-Origin');
      response.removeHeader('Access-Control-Allow-Credentials');
      response.setHeader('Vary', 'Origin');
      if (action === 'snapshot') {
        assertRequestHostAndOrigin(
          request,
          origin,
          options.allowedHosts,
          false,
        );
        sendJson(
          response,
          200,
          await service.getSnapshot(
            new URL(url, 'http://localhost').searchParams.get('locale') ??
              undefined,
          ),
        );
        return;
      }
      const input = await readWriteRequest(
        request,
        response,
        action === 'scan',
        origin,
        options.allowedHosts,
      );
      if (action === 'scan') {
        // 扫描后同样按调用方语言返回，避免自定义界面多取一次快照。
        const locale = new URL(url, 'http://localhost').searchParams.get(
          'locale',
        );
        sendJson(response, 200, await service.scan(locale ?? undefined));
      } else if (action === 'set') {
        assertUpdate(input);
        sendJson(response, 200, await service.set(input));
      } else {
        assertMutation(input);
        sendJson(response, 200, await service.remove(input));
      }
    } catch (cause) {
      let error: ReviewProblem;
      if (cause instanceof ReviewProblem) {
        error = cause;
      } else if (cause instanceof DuplicateJsonKeyError) {
        error = new ReviewProblem(
          'DUPLICATE_JSON_KEY',
          409,
          cause.zh,
          cause.en,
        );
      } else if (cause instanceof SyntaxError) {
        error = new ReviewProblem(
          'INVALID_JSON',
          400,
          'JSON 内容无效或超出嵌套深度限制。',
          'JSON content is invalid or exceeds nesting depth limit.',
        );
      } else {
        // 输出未知异常原始原因，避免开发服务器静默吞错。
        console.error(
          diagnosticMessage(
            `[ai-i18n] 审校接口“${action}”处理失败：`,
            `[ai-i18n] Review endpoint "${action}" failed:`,
          ),
          cause,
        );
        error = new ReviewProblem(
          'INTERNAL_ERROR',
          500,
          '审校操作失败。',
          'The review operation failed.',
        );
      }
      sendJson(response, error.status, {
        error: { code: error.code, zh: error.zh, en: error.en },
      });
    }
  };
}
