# Security Policy

## Supported versions

| Version | Supported |
| :--- | :--- |
| 1.1.x | ✅ |
| 1.0.x | ⚠️ security fixes only |

## Data-handling model

PhotoEditooo is a static client-side application. There is no backend, no account system and no telemetry.

### 1. Local files never leave the browser

Opening an image, PSD or `.photoeditooo` file decodes it in memory with `createImageBitmap`, object URLs or
`FileReader`. No upload endpoint exists in the codebase.

### 2. Remote URL import is direct-first and proxy-opt-in

`ImageLoader.loadUrlToLayer` performs, in order:

1. a direct `<img crossOrigin="anonymous">` request to the image host;
2. a direct `fetch(..., { mode: 'cors', credentials: 'omit' })` against the same host and a local object-URL
   decode;
3. **only if both fail**, and **only after the user confirms a dialog**, a request through the third-party
   proxy `images.weserv.nl`.

The consent dialog states that the remote URL — not any local file — will be shared with that host. Declining
aborts the import; the document is untouched. No local image data is ever sent to the proxy, because only remote
URLs reach this code path.

### 3. Google Fonts

When a font family that is neither a system font nor already loaded is selected, the app adds a stylesheet link
to `fonts.googleapis.com` (and the font files come from `fonts.gstatic.com`). This discloses the font name and
the user's IP to Google, in the same way as any web page using Google Fonts. No image or document data is
included. System fonts and bundled fallbacks require no network access.

### 4. Autosave stays on the device

Autosave writes the serialized current document into IndexedDB (`photoeditooo` → `autosave` → `current`) on the
user's machine. It is cleared on a successful export and can be discarded from the recovery dialog. It is never
transmitted.

### 5. Web Worker

Filter and adjustment jobs run in a same-origin module worker created from a bundled asset. Pixel buffers are
transferred, not copied to any network destination.

### 6. Content Security Policy

The deployed headers (`vercel.json`) set:

```
default-src 'self';
script-src 'self';
worker-src 'self' blob:;
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
img-src 'self' data: blob: https:;
font-src 'self' data: https://fonts.gstatic.com;
connect-src 'self' blob: data: https:;
frame-ancestors 'none'; base-uri 'self'; form-action 'self';
```

Notes:

- `script-src 'self'` means no inline scripts and no third-party script execution.
- `'unsafe-inline'` is required for `style-src` because the editor positions panels with inline styles.
- `img-src … https:` allows loading remote images once the user requests them.
- `connect-src … https:` is required for the direct CORS fetch and the optional proxy.
- `frame-ancestors 'none'` plus `X-Frame-Options: DENY` prevents clickjacking.

Other headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`,
`Permissions-Policy` disabling camera, microphone, geolocation, browsing-topics and payment, and HSTS.

## Input validation

| Surface | Validation |
| :--- | :--- |
| Raster / PSD file size | 50 MB (raster), 100 MB (PSD) |
| Canvas dimensions | clamped to 16384 px per edge and ~67 MP total, aspect preserved |
| Project file | JSON schema check, version gate (major ≤ 1), ≤ 100 layers, ≤ 64 M pixels including masks |
| Project pixel payloads | base64 PNG/JPEG/WebP data URLs only; `blob:` and malformed payloads rejected |
| Layer masks in projects | same data-URL allowlist as layer pixels |
| Layer ids in projects | `[A-Za-z0-9_-]{1,64}`, duplicates rejected, dangling group ids cleared |
| Text metadata | length/size clamps, control characters not interpreted |
| PSD | `8BPS` signature, size cap, truncation checks, layer cap, `ag-psd` parse errors surfaced |
| Remote URLs | `https:`, `data:image/`, `blob:` only; other protocols rejected before any request |
| Download filenames | path separators and illegal characters stripped, length capped |

SVG files are decoded through the image pipeline (rasterised), so embedded scripts do not execute.

## Threat model notes

- A malicious **PSD** can still exhaust memory within the documented limits; the caps above exist to bound that.
- A malicious **image host** can serve content that fails to decode; the app reports the error and keeps the
  current document.
- Third-party proxy use is the only case where a URL leaves the browser without the user having typed it into
  a file picker, and it is gated behind explicit consent.

## Reporting a vulnerability

Please report privately before public disclosure:

- Open a confidential security advisory on the repository, or
- Email `security@photoeditooo.com`.

Include reproduction steps, browser version and a proof of concept if possible. We aim to acknowledge within
48 hours and to ship a fix or mitigation promptly. Please do not include real personal photos in reports; a
synthetic file that triggers the issue is enough.
