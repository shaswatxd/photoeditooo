# Security Policy

## Supported versions

| Version | Supported |
| :--- | :--- |
| 2.2.x | Supported |
| < 2.2.0 | Not supported |

## Architecture and data handling

PhotoEditooo is a browser-first image editor deployed on Vercel with one server-side endpoint: a same-origin image relay at `/api/proxy` used exclusively for the "Open from URL" feature. There is no user account system, database, or analytics service.

### 1. Local files stay on the device

Opening local images, PSD files, or `.photoeditooo` projects decodes them in browser memory (`createImageBitmap`, object URLs, or `FileReader`). Local files are never uploaded to `/api/proxy` or any other server.

### 2. Same-origin image relay (`/api/proxy`)

When a user enters a URL in "Open from URL" (or pastes an image URL), `ImageLoader` attempts:

1. A direct `<img crossOrigin="anonymous">` load from the target host.
2. A direct CORS `fetch(..., { mode: 'cors', credentials: 'omit' })`.
3. This deployment's same-origin `/api/proxy?url=...` serverless function.

The relay exists solely to fetch public images from hosts that do not send CORS headers. It enforces:

- **Same-origin guard (`api/_lib/originGuard.mjs`):** Requests are verified against `Origin`, `Sec-Fetch-Site`, and `Host` headers so only this deployment (or local development) can use the endpoint; cross-origin requests receive HTTP 403.
- **Per-IP rate limiting (`api/_lib/rateLimit.mjs`):** Each client IP is throttled to 30 requests per 60 seconds. When `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (or Vercel KV `KV_REST_API_URL` / `KV_REST_API_TOKEN`) are configured, rate limiting runs globally via the Upstash REST pipeline; otherwise it falls back to an in-memory token bucket per isolate. Excess requests receive HTTP 429 with `Retry-After`.
- **Honest User-Agent:** Upstream requests identify themselves as `PhotoEditooo-ImageRelay/2.1 (+https://photoeditooo.vercel.app)` without spoofing referers or browser headers to bypass hotlink protection.
- **SSRF protection (`api/_lib/target.mjs`, `api/_lib/pinnedFetch.mjs`):** Only `http:` and `https:` URLs are accepted. Private, loopback, link-local, multicast, and reserved IPv4/IPv6 ranges are blocked, including IPv6 forms that embed or translate to an IPv4 address (IPv4-mapped, IPv4-compatible, NAT64, 6to4, Teredo). Every connection, including each redirect hop (up to 5), is opened through a DNS lookup that only returns addresses that passed this check, so a DNS answer that changes between the check and the request (DNS rebinding) cannot reach an internal address.
- **Content sniffing (`api/_lib/sniff.mjs`):** Response bytes are checked for image magic headers rather than trusting upstream `Content-Type`. Responses are served with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`.
- **Size and time limits:** Responses are capped at 4.3 MB on Vercel (30 MB locally) with a 20-second timeout.

No third-party image proxy is used.

### 3. On-device AI segmentation

Subject segmentation and background removal run locally using MediaPipe WASM and `.tflite` models served from this origin (`/mediapipe/` and `/models/`). Image pixels are not sent to any remote inference service.

### 4. External requests initiated by optional features

- **Google Fonts:** Selecting a non-system font loads stylesheets from `fonts.googleapis.com` and font files from `fonts.gstatic.com`.
- **Stock Photos and Online Elements:** Searching Stock Photos or online sticker/icon catalogs queries the respective public image/icon APIs directly from the browser.

### 5. Autosave

Autosave writes serialized project snapshots to IndexedDB (`photoeditooo` -> `autosave` -> `current`) on the user's device. Snapshots are never transmitted over the network and can be deleted from Settings.

### 6. HTTP security headers

Production responses are configured in `vercel.json` with:

- `Content-Security-Policy` sets `object-src 'none'`, restricts script execution to `'self'` and `'wasm-unsafe-eval'` (required for MediaPipe WASM), blocks framing via `frame-ancestors 'none'`, and locks `base-uri` and `form-action` to `'self'`. `img-src` and `connect-src` permit `https:` because "Open from URL" loads user-provided HTTPS image URLs directly before falling back to `/api/proxy`, and optional Stock Photos / Iconify / Google Fonts features query HTTPS APIs.
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `Referrer-Policy: strict-origin-when-cross-origin`, and a restrictive `Permissions-Policy`.

## Input validation

| Surface | Validation |
| :--- | :--- |
| Raster and PSD files | 50 MB (raster), 100 MB (PSD) |
| Canvas dimensions | Platform-aware caps (iOS/iPadOS 16.7 MP / 4096 px per edge; desktop/Android 67 MP / 16384 px per edge) |
| Project files (`.photoeditooo`) | Schema validation, version gate, max 100 layers, max 64 MP total pixels, base64 image data-URL allowlist, sanitized layer IDs |
| PSD files | `8BPS` signature check, size and layer limits (100 layers), parse errors surfaced |
| Remote URLs | `http:`/`https:`/`data:image/`/`blob:` allowlist; SSRF filtering in `/api/proxy` |
| Export filenames | Path separators and unsafe characters stripped, length capped |

## Reporting a vulnerability

Report security issues privately before public disclosure:

- Open a private security advisory on the repository, or
- Email `shaswatcrafts@gmail.com`.

Include reproduction steps, browser/runtime version, and a minimal synthetic test file rather than personal photos.
