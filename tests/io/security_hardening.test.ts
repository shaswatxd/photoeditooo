import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('Phase 9: Security and Deployment Hardening', () => {
  it('vercel.json enforces a strict CSP without eval in script-src', () => {
    const configPath = path.resolve(__dirname, '../../vercel.json');
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };

    const rootHeaders = config.headers?.find((h) => h.source === '/(.*)')?.headers ?? [];
    const csp = rootHeaders.find((h) => h.key === 'Content-Security-Policy')?.value ?? '';

    expect(csp.length).toBeGreaterThan(0);
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    // MediaPipe compiles its self-hosted WASM runtime, which needs the narrow
    // 'wasm-unsafe-eval' grant — but never the full 'unsafe-eval' one.
    expect(csp).toContain("'wasm-unsafe-eval'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("connect-src 'self' blob: data: https:");
    expect(csp).toContain("img-src 'self' data: blob: https:");
  });
});
