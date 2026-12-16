import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Every path but the HEIC decoder worker, which carries its own policy. */
const PAGE_SOURCE = '/((?!assets/heicDecode\\.worker-).*)';
const HEIC_WORKER_SOURCE = '/assets/heicDecode.worker-(.*)';

interface VercelHeaders {
  headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
}

function readConfig(): VercelHeaders {
  return JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../vercel.json'), 'utf8')) as VercelHeaders;
}

describe('Phase 9: Security and Deployment Hardening', () => {
  it('vercel.json enforces a strict CSP without eval in script-src', () => {
    const configPath = path.resolve(__dirname, '../../vercel.json');
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };

    const rootHeaders = config.headers?.find((h) => h.source === PAGE_SOURCE)?.headers ?? [];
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

  it('only the HEIC decoder worker may use eval, and the page rule skips just that file', () => {
    const config = readConfig();
    const pageRule = new RegExp(`^${PAGE_SOURCE}$`);
    expect(pageRule.test('/index.html')).toBe(true);
    expect(pageRule.test('/assets/index-abc123.js')).toBe(true);
    expect(pageRule.test('/assets/psd.worker-abc123.js')).toBe(true);
    expect(pageRule.test('/assets/heicDecode.worker-abc123.js')).toBe(false);

    const workerHeaders = config.headers?.find((h) => h.source === HEIC_WORKER_SOURCE)?.headers ?? [];
    const workerCsp = workerHeaders.find((h) => h.key === 'Content-Security-Policy')?.value ?? '';
    expect(workerCsp).toContain("default-src 'none'");
    expect(workerCsp).toContain("'unsafe-eval'");
    expect(workerCsp).toContain('worker-src blob:');
    expect(workerHeaders.some((h) => h.key === 'X-Content-Type-Options')).toBe(true);

    const evalRules = (config.headers ?? []).filter((rule) =>
      rule.headers.some((h) => h.key === 'Content-Security-Policy' && h.value.includes("'unsafe-eval'"))
    );
    expect(evalRules.map((rule) => rule.source)).toEqual([HEIC_WORKER_SOURCE]);
  });
});
