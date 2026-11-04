# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 1.0.x   | :white_check_mark: |

## Security Model & Data Privacy

`photoeditooo` is a 100% client-side raster and vector photo editing workstation.

1. **Zero Server Storage**: All image processing, layer rendering, filtering, history snapshots, and PSD parsing are executed entirely in-memory inside the user's browser sandbox using high-performance HTML5 Canvas 2D buffers. No images or documents are ever uploaded to any third-party server or cloud backend. (Dedicated Web Workers and WebAssembly acceleration are planned on the future performance roadmap).
2. **Hardened Content Security Policy (CSP)**: The application strictly enforces frame ancestor protection (`frame-ancestors 'none'`) to prevent clickjacking attacks, restricts script execution strictly to `'self'` (no `'unsafe-inline'` or `'wasm-unsafe-eval'`), permits network fetch only to safe image sources (`connect-src 'self' blob: data: https:`), and disallows dangerous browser permission capabilities (camera, microphone, geolocation, browsing-topics, payment).
3. **No External Trackers**: The application contains no analytics telemetry, advertising SDKs, or fingerprinting trackers.
4. **Offline Capability & PWA Roadmap**: While fully functional client-side without internet connectivity once loaded, service-worker based PWA offline asset caching is tracked as a future roadmap feature.

## Reporting a Vulnerability

If you discover any security vulnerabilities or concerns in `photoeditooo`, please report them responsibly:

- **Email**: `security@photoeditooo.com` (or submit a confidential security advisory through GitHub).
- Please do not disclose vulnerabilities publicly in issues or pull requests until they have been reviewed and addressed.
- Include detailed reproduction steps, browser version, and proof of concept if applicable.
- We aim to acknowledge reports within 24 hours and release security patches promptly.
