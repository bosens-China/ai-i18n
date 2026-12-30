import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createServer, type Plugin } from 'vite';
import { expect, test, vi } from 'vitest';
import {
  createReviewApiMiddleware,
  resolveAiI18nReviewService,
  type ReviewSnapshot,
} from '../src/review-protocol.js';
import { aiI18n } from '../src/plugin/plugin.js';
import { ExtractionIndex } from '../src/store/extraction-index.js';

test('review mutations distinguish committed writes from failures before a write when a snapshot cannot load', async () => {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-review-write-')),
  );
  const directory = path.join(root, 'i18n/locales');
  const base = path.join(directory, 'fr.json');
  const manual = path.join(directory, 'fr.manual.json');
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(root, 'main.ts'), "console.log(t('Save'))");
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0, watch: null },
    plugins: [
      aiI18n({
        autoImport: true,
        sourceLang: 'en',
        locales: ['en', 'fr'].map((value) => ({ value, label: value })),
      }),
      {
        name: 'review-write-test',
        configureServer(server) {
          server.middlewares.use(
            createReviewApiMiddleware(resolveAiI18nReviewService(server)),
          );
        },
      },
    ],
  });
  try {
    await server.listen();
    await server.environments.client!.transformRequest('/main.ts');
    const origin = `http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}`;
    const api = `${origin}/__ai-i18n/api`;
    const post = (action: 'set' | 'remove', layer: 'base' | 'manual') =>
      fetch(`${api}/${action}`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({
          locale: 'fr',
          key: 'Save',
          layer,
          ...(action === 'set' && { value: 'Sauver' }),
        }),
      });
    const invalid = '{"Save":"A","Save":"B"}';
    await fs.writeFile(manual, invalid);
    for (const action of ['set', 'remove'] as const) {
      // 修改基础层能成功，但读取包含两层的快照会遇到人工层的重复键。
      const committed = await post(action, 'base');
      expect(JSON.parse(await fs.readFile(base, 'utf8'))).toEqual(
        action === 'set' ? { Save: 'Sauver' } : {},
      );
      expect(committed.status).toBe(500);
      expect(await committed.json()).toMatchObject({
        error: {
          code: 'WRITE_COMMITTED_SNAPSHOT_FAILED',
          zh: expect.any(String),
          en: expect.any(String),
        },
      });
      // 同一请求此时无需写盘，快照错误保留原有协议。
      const unchanged = await post(action, 'base');
      expect(unchanged.status).toBe(409);
      expect(await unchanged.json()).toMatchObject({
        error: { code: 'DUPLICATE_JSON_KEY' },
      });
    }
    const rejected = await post('set', 'manual');
    expect(rejected.status).toBe(409);
    expect(await rejected.json()).toMatchObject({
      error: { code: 'DUPLICATE_JSON_KEY' },
    });
    expect(await fs.readFile(manual, 'utf8')).toBe(invalid);
    await fs.writeFile(manual, '{}');
    const refreshed = await fetch(`${api}/snapshot?locale=fr`);
    expect(refreshed.status).toBe(200);
    expect((await refreshed.json()).entries).toContainEqual(
      expect.objectContaining({ key: 'Save', base: null, manual: null }),
    );
  } finally {
    await server.close();
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('custom review plugin serves the protocol directly and edits both locale layers with HMR', async () => {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-review-')),
  );
  const directory = path.join(root, 'i18n/locales');
  const custom: Plugin = {
    name: 'custom-review',
    configureServer(server) {
      const service = resolveAiI18nReviewService(server);
      expect(resolveAiI18nReviewService(server)).toBe(service);
      server.middlewares.use(
        createReviewApiMiddleware(service, { base: '/custom/api' }),
      );
    },
  };
  const adapter = vi.fn();
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(
    path.join(directory, 'fr.json'),
    JSON.stringify({ Save: 'Sauver' }),
  );
  await fs.writeFile(
    path.join(directory, 'fr.manual.json'),
    JSON.stringify({ Save: 'Enregistrer' }),
  );
  await fs.writeFile(
    path.join(root, 'app.html'),
    '<script type="module" src="/main.ts"></script>',
  );
  await fs.writeFile(
    path.join(root, 'main.ts'),
    "import { t } from 'virtual:ai-i18n'; console.log(t('Save', {comment: 'button'}), t`Count ${3}`)",
  );
  const server = await createServer({
    root,
    configFile: false,
    input: 'app.html',
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0 },
    resolve: {
      alias: {
        '@ai-i18n/vite/runtime': path.resolve('packages/vite/src/runtime.ts'),
      },
    },
    plugins: [
      aiI18n({
        sourceLang: 'en',
        locales: ['en', 'fr', 'de'].map((value) => ({ value, label: value })),
        adapter,
      }),
      custom,
    ],
  });
  try {
    await server.listen();
    const origin = `http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}`;
    const api = `${origin}/custom/api`;
    const send = vi.spyOn(server.environments.client!.hot, 'send');
    const post = (action: string, body: unknown, requestOrigin = origin) =>
      fetch(`${api}/${action}`, {
        method: 'POST',
        headers: { origin: requestOrigin, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    const scanWith = (locale?: string) =>
      fetch(`${api}/scan${locale ? `?locale=${locale}` : ''}`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: '{}',
      });
    const scan = await scanWith();
    expect(scan.status).toBe(200);
    const snapshot = (await scan.json()) as ReviewSnapshot;
    expect(snapshot.files).toEqual(['main.ts']);
    expect(snapshot.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'Save#button',
          source: 'Save',
          comment: 'button',
          fallback: 'Enregistrer',
          base: null,
          manual: null,
        }),
        expect.objectContaining({
          key: 'Count {{0}}',
          locations: [expect.stringMatching(/^main\.ts:1:\d+$/u)],
        }),
      ]),
    );
    expect(await new ExtractionIndex(root).load()).toHaveProperty(
      'Save#button',
    );
    const target = { locale: 'fr', key: 'Save#button', layer: 'base' };
    // 两个并发请求写入同一语言层时均需保留，随后通过 Dev watcher 更新业务运行时。
    const writes = await Promise.all([
      post('set', { ...target, value: 'Sauvegarder' }),
      post('set', { ...target, key: 'Count {{0}}', value: 'Compte {{0}}' }),
    ]);
    expect(writes.map((res) => res.status)).toEqual([200, 200]);
    await vi.waitFor(() =>
      expect(send).toHaveBeenCalledWith('ai-i18n:locale-update', {
        locale: 'fr',
        messages: expect.objectContaining({
          'Save#button': 'Sauvegarder',
          'Count {{0}}': 'Compte {{0}}',
        }),
      }),
    );
    // 扫描接口接受 locale：自定义界面无需扫描后再取一次快照。
    expect((await (await scanWith('de')).json()).entries).toContainEqual(
      expect.objectContaining({ key: target.key, base: null, manual: null }),
    );
    expect((await (await scanWith('fr')).json()).entries).toContainEqual(
      expect.objectContaining({ key: target.key, base: 'Sauvegarder' }),
    );
    expect(
      (
        await (
          await post('set', { ...target, layer: 'manual', value: 'Action' })
        ).json()
      ).entries,
    ).toContainEqual(
      expect.objectContaining({
        key: target.key,
        base: 'Sauvegarder',
        manual: 'Action',
      }),
    );
    await post('remove', target);
    const removed = await post('remove', { ...target, layer: 'manual' });
    expect((await removed.json()).entries).toContainEqual(
      expect.objectContaining({
        key: target.key,
        base: null,
        manual: null,
        fallback: 'Enregistrer',
      }),
    );
    expect(
      JSON.parse(await fs.readFile(path.join(directory, 'fr.json'), 'utf8')),
    ).toEqual({ Save: 'Sauver', 'Count {{0}}': 'Compte {{0}}' });
    const other = await fetch(`${api}/snapshot?locale=de`);
    expect((await other.json()).entries).toContainEqual(
      expect.objectContaining({ key: target.key, fallback: null }),
    );
    for (const [change, code] of [
      [{ locale: 'en' }, 'UNKNOWN_LOCALE'],
      [{ locale: '../other' }, 'UNKNOWN_LOCALE'],
      [{ key: '__proto__' }, 'UNKNOWN_MESSAGE'],
      [{ layer: 'wrong' }, 'INVALID_INPUT'],
      [{ key: 'Count {{0}}' }, 'TEMPLATE_TOKEN_MISMATCH'],
    ] as const) {
      const response = await post('set', {
        ...target,
        value: 'Invalid',
        ...change,
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        error: { code, zh: expect.any(String), en: expect.any(String) },
      });
    }
    expect(
      (await post('set', { ...target, value: 'Bad' }, 'http://other.test'))
        .status,
    ).toBe(403);
    expect(
      (
        await fetch(`${api}/snapshot?locale=fr`, {
          headers: { origin: 'http://other.test' },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${api}/snapshot?locale=fr`, {
          headers: { 'sec-fetch-site': 'cross-site' },
        })
      ).status,
    ).toBe(403);
    const sameOriginSnapshot = await fetch(`${api}/snapshot?locale=fr`);
    expect(sameOriginSnapshot.status).toBe(200);
    expect(sameOriginSnapshot.headers.get('access-control-allow-origin')).toBe(
      null,
    );
    expect(sameOriginSnapshot.headers.get('vary')).toContain('Origin');
    // 非法/非回环 Host（DNS Rebinding）在未显式配置 origin 时必须拒绝。
    const { request: httpRequest } = await import('node:http');
    const port = (server.httpServer!.address() as AddressInfo).port;
    const rebindStatus = await new Promise<number>((resolve, reject) => {
      const req = httpRequest(
        {
          hostname: '127.0.0.1',
          port,
          path: '/custom/api/snapshot?locale=fr',
          headers: { host: `evil.test:${port}` },
        },
        (res) => {
          res.resume();
          res.on('end', () => resolve(res.statusCode ?? 0));
        },
      );
      req.on('error', reject);
      req.end();
    });
    expect(rebindStatus).toBe(403);
    // 超过 64 KiB 必须返回 413 并标记 Connection: close。
    const tooLarge = await fetch(`${api}/set`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        ...target,
        value: 'x'.repeat(70 * 1024),
      }),
    });
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.headers.get('connection')?.toLowerCase()).toBe('close');
    expect((await fetch(`${api}/snapshot?locale=unknown`)).status).toBe(400);
    await fs.writeFile(path.join(root, 'main.ts'), 'export const empty = true');
    expect((await post('set', { ...target, value: 'Stale' })).status).toBe(400);
    expect((await (await post('scan', {})).json()).entries).toEqual([]);
    expect(adapter).not.toHaveBeenCalled();
  } finally {
    await server.close();
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('logs unexpected errors before returning a 500 review API response', async () => {
  const cause = new Error('disk EACCES');
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  const middleware = createReviewApiMiddleware({
    getSnapshot: async () => {
      throw cause;
    },
    scan: async () => {
      throw cause;
    },
    set: async () => {
      throw cause;
    },
    remove: async () => {
      throw cause;
    },
  });
  let status = 0;
  let body = '';
  const response = {
    removeHeader() {},
    setHeader() {},
    writeHead(code: number) {
      status = code;
    },
    end(payload: string) {
      body = payload;
    },
  };
  try {
    await middleware(
      {
        url: '/__ai-i18n/api/snapshot',
        method: 'GET',
        headers: { host: '127.0.0.1:5173' },
        socket: {},
      } as never,
      response as never,
      () => {},
    );
    expect(status).toBe(500);
    expect(JSON.parse(body)).toMatchObject({
      error: { code: 'INTERNAL_ERROR' },
    });
    expect(errorSpy).toHaveBeenCalledWith(expect.any(String), cause);
  } finally {
    errorSpy.mockRestore();
  }
});
