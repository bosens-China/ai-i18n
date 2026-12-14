# Review Page & Review Protocol

Review is an optional Dev-only surface. Decide which route the user wants before adding dependencies:

1. **Use the official page** (`@ai-i18n/review`) — default when the user says "review/page/校对" without further constraints.
2. **Mount a custom frontend on the protocol** (`@ai-i18n/vite/review-protocol`) — only when the user explicitly wants their own page, internal tool, or a different host.

Do not copy the review UI into the app, and do not inject an in-page launcher or floating button: Review is a separate same-origin page opened by URL.

## Official Page

- Install `@ai-i18n/review` as a devDependency and register `aiI18nReview()` beside `aiI18n()` in `vite.config.*`. Exactly one `aiI18n()` must be present in that config.
- Options: `{ base?: string; printUrl?: boolean; origin?: string }`. `base` defaults to `/__ai-i18n/` and must be a non-root same-origin path; `origin` only accepts an `http(s)://` origin and is required when a reverse proxy terminates TLS.
- The plugin is `apply: 'serve'`; it must not appear in production output, and no build configuration is needed.
- The page writes `i18n/locales/<locale>.json` (base) and `<locale>.manual.json` (manual, higher priority) through the Dev server; saving triggers HMR. When telling the user what to edit, name the file and layer instead of saying "edit the translation", and default to the base layer unless they ask for an override.

## Custom Frontend

```ts
import {
  createReviewApiMiddleware,
  resolveAiI18nReviewService,
} from '@ai-i18n/vite/review-protocol';

export const customReview = {
  name: 'custom-review',
  apply: 'serve' as const,
  configureServer(server) {
    server.middlewares.use(
      createReviewApiMiddleware(resolveAiI18nReviewService(server), {
        base: '/__ai-i18n/api', // full prefix, configurable
        // origin: 'https://dev.example.com',
      }),
    );
  },
};
```

Serve the UI on a same-origin path and call the API from it. Contract:

| Endpoint | Method | Input | Result |
| --- | --- | --- | --- |
| `/snapshot?locale=<l>` | GET | — | `ReviewSnapshot` |
| `/scan[?locale=<l>]` | POST | — | rescan entries, snapshot for that locale |
| `/set` | POST | `{ locale, key, layer, value }` | snapshot for `locale` |
| `/remove` | POST | `{ locale, key, layer }` | snapshot for `locale` |

- `ReviewSnapshot` = `{ sourceLang, locales, files, entries }` (`locales` lists target locales only and excludes `sourceLang`); `ReviewEntry` = `{ key, source, comment?, locations, base, manual, fallback? }`. Types come from `@ai-i18n/core` (re-exported by `review-protocol`).
- All `POST` endpoints (`/scan`, `/set`, `/remove`) require same-origin `Origin` (compared with `origin` when configured), `content-type: application/json`, and a body ≤ 64 KiB. Errors return `{ error: { code, zh, en } }`; switch on `code`, never on `zh`/`en`.
- `WRITE_COMMITTED_SNAPSHOT_FAILED` means the write succeeded but the returned snapshot failed: re-read the snapshot for that locale and do not resubmit.
- `TEMPLATE_TOKEN_MISMATCH`, `UNKNOWN_MESSAGE` (key no longer active), `UNKNOWN_LOCALE`, `INVALID_INPUT`, `DUPLICATE_JSON_KEY` are recoverable client errors (400/409). Surface `zh`/`en` to the user and keep the user's input.
- The service rebuilds the source-location index from the Dev module graph, so unvisited Dev pages only appear after visiting them in the browser or running `POST /scan` (the Review Scan button or CLI `scan`). `POST /scan` invalidates the client module graph, so do not call it on every keystroke.

## Error Recovery

- `[ai-i18n] Review requires exactly one aiI18n() instance`: the config has zero or several `aiI18n()` plugins. Fix the plugin list; do not call `resolveAiI18nReviewService` outside `configureServer`.
- Page returns 404 or a blank screen: confirm the plugin is registered (not only installed), that `base` matches the URL you opened, and that the Dev server was restarted after editing `vite.config.*`.
- Writes rejected with 403: the browser Origin differs from the Dev server host, typically through a proxy or tunnel. Register `origin` instead of disabling security.
- Writes rejected with 415: send `content-type: application/json`; do not proxy the request through a form upload.

## Verification

- Terminal check without a browser: `curl -s "http://localhost:5173/__ai-i18n/api/snapshot?locale=en-US" | head -c 400` returns `sourceLang`, `locales`, `files`, and `entries`. Adjust the port to the printed URL.
- Dev server: open the printed URL (or `base`), confirm the file tree, inline editors, placeholder validation, and that saving updates the app via HMR.
- Build: confirm `vite build` output contains no review page or API middleware and no review asset.
- Custom frontends: confirm a cross-origin `POST` is rejected with 403 and a non-JSON body with 415.
