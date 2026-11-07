import { describe, it, expect } from 'vitest';
import vercelConfig from '../../vercel.json';

describe('Phase 9: Security and Deployment Hardening', () => {
  it('vercel.json enforces a strict CSP without eval in script-src', () => {
    const globalHeaders = vercelConfig.headers.find((h: any) => h.source === '/(.*)');
    expect(globalHeaders).toBeDefined();

    const cspHeader = globalHeaders?.headers.find((h: any) => h.key === 'Content-Security-Policy');
    expect(cspHeader).toBeDefined();

    const cspVal = cspHeader?.value || '';
    expect(cspVal).toContain("script-src 'self'");
    expect(cspVal).not.toContain("script-src 'self' 'unsafe-inline'");
    // MediaPipe compiles its self-hosted WASM runtime, which needs the narrow
    // 'wasm-unsafe-eval' grant — but never the full 'unsafe-eval' one.
    expect(cspVal).toContain("'wasm-unsafe-eval'");
    expect(cspVal).not.toContain("'unsafe-eval'");
    expect(cspVal).toContain("worker-src 'self' blob:");
    expect(cspVal).toContain("connect-src 'self' blob: data: https:");
    expect(cspVal).toContain("img-src 'self' data: blob: https:");
  });
});
