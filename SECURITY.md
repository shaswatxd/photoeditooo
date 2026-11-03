# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 1.0.x   | :white_check_mark: |

## Security Model & Data Privacy

`photoeditooo` is a 100% client-side raster and vector photo editing workstation.

1. **Zero Server Storage**: All image processing, layer rendering, filtering, history snapshots, and PSD parsing are executed entirely in-memory inside the user's browser sandbox using HTML5 Canvas 2D and WebAssembly/Web Workers. No images or documents are ever uploaded to any third-party server or backend.
2. **Content Security Policy (CSP)**: The application strictly enforces frame ancestor protection (`frame-ancestors 'none'`) to prevent clickjacking attacks, blocks unauthorized script injection, and disallows dangerous permission capabilities (camera, microphone, geolocation).
3. **No External Trackers**: The application contains no analytics telemetry or fingerprinting trackers.

## Reporting a Vulnerability

If you discover any security vulnerabilities or concerns in `photoeditooo`, please report them responsibly:

- **Email**: `security@photoeditooo.com` (or submit a confidential security advisory through GitHub).
- Please do not disclose vulnerabilities publicly in issues or pull requests until they have been reviewed and addressed.
- Include detailed reproduction steps, browser version, and proof of concept if applicable.
- We aim to acknowledge reports within 24 hours and release security patches promptly.
