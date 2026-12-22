import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs build helper without types
import { patchLibrawWorker } from '../../scripts/librawNoEval.mjs';

describe('libraw-wasm CSP patch', () => {
  const source = readFileSync(resolve(__dirname, '../../node_modules/libraw-wasm/dist/worker.js'), 'utf8');

  it('removes every new Function() from the installed worker', () => {
    expect(source).toMatch(/new Function\s*\(/);
    const patched: string = patchLibrawWorker(source);
    expect(patched).not.toMatch(/new Function\s*\(/);
    expect(patched).toContain('toClassParamWire,...rest');
  });

  it('fails loudly when the library code no longer matches', () => {
    expect(() => patchLibrawWorker('const x = 1;')).toThrow(/libraw-wasm/);
  });
});
