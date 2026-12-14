import { createElement, Suspense, type ComponentType } from 'react';
import { renderToString } from 'react-dom/server';
import { prerender } from 'react-dom/static';
import { describe, expect, it } from 'vitest';
import { resetFailedLoads, resetPendingLoads, retryableLazy } from '../../src/utils/retryableLazy';

const Loaded: ComponentType = () => createElement('p', null, 'loaded');

async function render(C: ComponentType): Promise<string> {
  const { prelude } = await prerender(createElement(Suspense, { fallback: 'wait' }, createElement(C)), {
    onError: () => undefined,
  });
  return new Response(prelude).text();
}

describe('retryableLazy', () => {
  it('downloads again after a failure only when asked to', async () => {
    let calls = 0;
    const C = retryableLazy(() =>
      ++calls === 1
        ? Promise.reject(new Error('Failed to fetch dynamically imported module: x.js'))
        : Promise.resolve({ default: Loaded })
    );
    expect(await render(C)).not.toContain('loaded');
    // No restart on its own: rendering again does not start a second download.
    expect(await render(C)).not.toContain('loaded');
    expect(calls).toBe(1);
    resetFailedLoads();
    expect(await render(C)).toContain('loaded');
    expect(calls).toBe(2);
  });

  it('starts a new download after a cancelled one, and keeps a finished one', async () => {
    let calls = 0;
    const C = retryableLazy(() =>
      ++calls === 1
        ? new Promise<{ default: ComponentType }>(() => undefined)
        : Promise.resolve({ default: Loaded })
    );
    expect(renderToString(createElement(Suspense, { fallback: 'wait' }, createElement(C)))).toContain('wait');
    resetPendingLoads();
    expect(await render(C)).toContain('loaded');
    resetPendingLoads();
    expect(await render(C)).toContain('loaded');
    expect(calls).toBe(2);
  });
});
