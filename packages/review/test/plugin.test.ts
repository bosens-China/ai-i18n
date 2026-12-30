import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createLogger, createServer, resolveConfig } from 'vite';
import { expect, test, vi } from 'vitest';
import { aiI18n } from '@ai-i18n/vite';
import {
  createReviewApiMiddleware,
  type ReviewService,
} from '@ai-i18n/vite/review-protocol';
import { aiI18nReview } from '../src/index.js';

test.each([
  [undefined, '/__ai-i18n/', true],
  [{ base: '/quiet', printUrl: false }, '/quiet/', false],
  [
    {
      base: 'custom/check',
      origin: 'https://review.example',
    },
    '/custom/check/',
    true,
  ],
] as const)(
  'hosts the page, bundled assets and API on one dev server',
  async (options, base, printUrl) => {
    const root = await mkdtemp(
      path.join(os.tmpdir(), 'ai-i18n-review-plugin-'),
    );
    await writeFile(path.join(root, 'ai-i18n.config.ts'), 'export default {};');
    await writeFile(path.join(root, 'index.html'), "<p>t('Save')</p>");
    const siblingModule = `${base.slice(1, -1)}.ts`;
    await mkdir(path.dirname(path.join(root, siblingModule)), {
      recursive: true,
    });
    await writeFile(
      path.join(root, siblingModule),
      'export const sibling: number = 42;',
    );
    const logger = createLogger('silent');
    const info = vi.spyOn(logger, 'info');
    const server = await createServer({
      root,
      configFile: false,
      customLogger: logger,
      server: { host: '127.0.0.1', port: 0 },
      plugins: [aiI18n(), aiI18nReview(options)],
    });
    try {
      await server.listen();
      const origin = `http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}`;
      const url = new URL(base, origin);
      const sibling = await fetch(new URL(`${siblingModule}?import`, origin));
      expect(sibling.status).toBe(200);
      expect(await sibling.text()).toContain('export const sibling = 42');
      const redirect = await fetch(url.href.slice(0, -1), {
        redirect: 'manual',
      });
      expect(redirect.headers.get('location')).toBe(base);
      const htmlResponse = await fetch(url);
      expect(htmlResponse.headers.get('x-frame-options')).toBe('DENY');
      expect(htmlResponse.headers.get('content-security-policy')).toBe(
        "frame-ancestors 'none'",
      );
      const html = await htmlResponse.text();
      const module = html.match(/<script\b[^>]* src="([^"]+)"/u)?.[1];
      expect(module).toBeTruthy();
      const asset = await fetch(new URL(module!, url));
      expect(asset.status).toBe(200);
      expect(asset.headers.get('content-type')).toContain('javascript');
      expect(
        await (await fetch(new URL('api/snapshot', url))).json(),
      ).toMatchObject({ sourceLang: 'zh-CN', entries: [], files: [] });
      expect((await fetch(new URL('missing.js', url))).status).toBe(404);
      const write = (browserOrigin: string, action = 'set', body = {}) =>
        fetch(new URL(`api/${action}`, url), {
          method: 'POST',
          headers: {
            origin: browserOrigin,
            'content-type': 'application/json',
            'x-forwarded-proto': 'https',
            'x-forwarded-host': 'other.example',
          },
          body: JSON.stringify(body),
        });
      const publicOrigin =
        options && 'origin' in options ? options.origin : undefined;
      expect((await write(publicOrigin ?? origin)).status).toBe(400);
      if (publicOrigin) {
        expect((await write(origin)).status).toBe(403);
        expect((await write(publicOrigin, 'scan')).status).toBe(200);
        const saved = await write(publicOrigin, 'set', {
          locale: 'en-US',
          key: 'Save',
          value: 'Saved',
          layer: 'manual',
        });
        expect(saved.status).toBe(200);
        expect((await saved.json()).entries).toContainEqual(
          expect.objectContaining({ key: 'Save', manual: 'Saved' }),
        );
      }
      expect((await write('https://other.example')).status).toBe(403);
      // 只校验实际打印的地址与 printUrl 开关，不锁定提示文案。
      const hint = expect.stringContaining(
        new URL(base, publicOrigin ?? origin).href,
      );
      if (printUrl) expect(info).toHaveBeenCalledWith(hint);
      else expect(info).not.toHaveBeenCalledWith(hint);
    } finally {
      await server.close();
      await rm(root, { recursive: true, force: true });
    }
  },
);

test.each([
  '/',
  '///',
  '',
  'https://example.com/review',
  '//example.com/review',
  'mailto:review@example.com',
])('rejects invalid review base %j', (base) => {
  expect(() => aiI18nReview({ base })).toThrow(/base/);
});

test.each([
  '*',
  'null',
  'https://review.test/api',
  'ftp://review.test',
  'https://user@host.test',
])('rejects invalid external origin %s', (origin) => {
  expect(() =>
    createReviewApiMiddleware({} as ReviewService, { origin }),
  ).toThrow(/origin/);
});

test('production config excludes the review plugin', async () => {
  const config = await resolveConfig(
    { configFile: false, plugins: [aiI18nReview()] },
    'build',
  );
  expect(config.plugins.map((plugin) => plugin.name)).not.toContain(
    'ai-i18n:review',
  );
});
