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

async function readWriteRequest(
  request: IncomingMessage,
  allowEmpty: boolean,
  origin?: string,
): Promise<unknown> {
  const secure = 'encrypted' in request.socket && request.socket.encrypted;
  if (
    !request.headers.host ||
    request.headers.origin !==
      (origin ?? `${secure ? 'https' : 'http'}://${request.headers.host}`)
  ) {
    throw new ReviewProblem(
      'SAME_ORIGIN_REQUIRED',
      403,
      '审校写入只接受同源请求。',
      'Review writes require a same-origin request.',
    );
  }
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
    if (bytes > 64 * 1024)
      throw new ReviewProblem(
        'BODY_TOO_LARGE',
        413,
        '请求内容超过 64 KiB。',
        'The request body exceeds 64 KiB.',
      );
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
      if (action === 'snapshot') {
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
      const input = await readWriteRequest(request, action === 'scan', origin);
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
      const error =
        cause instanceof ReviewProblem
          ? cause
          : cause instanceof DuplicateJsonKeyError
            ? new ReviewProblem('DUPLICATE_JSON_KEY', 409, cause.zh, cause.en)
            : new ReviewProblem(
                'INTERNAL_ERROR',
                500,
                '审校操作失败。',
                'The review operation failed.',
              );
      sendJson(response, error.status, {
        error: { code: error.code, zh: error.zh, en: error.en },
      });
    }
  };
}
