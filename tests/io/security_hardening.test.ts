import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('Phase 9: Security and Deployment Hardening', () => {
  it('public/_headers enforces a strict CSP without eval in script-src', () => {
    const headersPath = path.resolve(__dirname, '../../public/_headers');
    const headersContent = fs.readFileSync(headersPath, 'utf8');

    expect(headersContent).toContain('Content-Security-Policy:');
    expect(headersContent).toContain("script-src 'self'");
    expect(headersContent).not.toContain("script-src 'self' 'unsafe-inline'");
    // MediaPipe compiles its self-hosted WASM runtime, which needs the narrow
    // 'wasm-unsafe-eval' grant — but never the full 'unsafe-eval' one.
    expect(headersContent).toContain("'wasm-unsafe-eval'");
    expect(headersContent).not.toContain("'unsafe-eval'");
    expect(headersContent).toContain("worker-src 'self' blob:");
    expect(headersContent).toContain("connect-src 'self' blob: data: https:");
    expect(headersContent).toContain("img-src 'self' data: blob: https:");
  });
});
