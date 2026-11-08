import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ImageLoader } from '../../src/core/io/ImageLoader';

class FakeImage {
  public static instances: FakeImage[] = [];
  public onload: (() => void) | null = null;
  public onerror: (() => void) | null = null;
  public crossOrigin: string | null = null;
  private source = '';

  constructor() {
    FakeImage.instances.push(this);
  }

  set src(value: string) {
    this.source = value;
    Promise.resolve().then(() => {
      // Every request fails, simulating a host that blocks direct access.
      this.onerror?.();
    });
  }

  get src(): string {
    return this.source;
  }
}

describe('Remote image loading privacy', () => {
  const originalImage = (globalThis as any).Image;
  const originalFetch = (globalThis as any).fetch;

  beforeEach(() => {
    FakeImage.instances = [];
    (globalThis as any).Image = FakeImage;
    (globalThis as any).fetch = vi.fn().mockRejectedValue(new Error('CORS blocked'));
  });

  afterEach(() => {
    (globalThis as any).Image = originalImage;
    (globalThis as any).fetch = originalFetch;
  });

  it('rejects unsafe URL protocols before any request', async () => {
    await expect(ImageLoader.loadUrlToLayer('file:///etc/passwd')).rejects.toThrow(
      'Untrusted image URL protocol'
    );
    expect(FakeImage.instances.length).toBe(0);
  });

  it('never forwards the URL to a third-party host when the host blocks access', async () => {
    const error = await ImageLoader.loadUrlToLayer('https://example.com/photo.jpg').catch((e) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain('blocked access');
    // Actionable next steps instead of a dead end.
    expect(error.message).toContain('Ctrl+V');
    expect(error.message).toContain('Open from Computer');

    const requestedUrls = FakeImage.instances.map((img) => img.src);
    expect(requestedUrls).toContain('https://example.com/photo.jpg');
    expect(requestedUrls.every((url) => !url.includes('images.weserv.nl'))).toBe(true);

    // The only network calls are the direct one and our own same-origin relay
    // (the relay is skipped in headless runs, where there is no location).
    const calls = (globalThis.fetch as any).mock.calls.map((args: unknown[]) => String(args[0]));
    expect(calls.every((url: string) => !url.includes('images.weserv.nl'))).toBe(true);
    expect(
      calls.every((url: string) => url.includes('example.com') || url.includes('/api/proxy'))
    ).toBe(true);
  });

  it('has no third-party proxy entry point left in the API', () => {
    // The old consent flag is gone; passing it must not reach the network.
    expect((ImageLoader as any).PROXY_HOST).toBeUndefined();
    expect(ImageLoader.loadUrlToLayer.length).toBeLessThan(3);
  });

  it('surfaces the relay’s own reason instead of a generic CORS message', async () => {
    const originalLocation = (globalThis as any).location;
    (globalThis as any).location = { protocol: 'https:', href: 'https://app.test/' };

    const reason =
      'That host only answers a real browser session (bot protection), so it cannot be fetched for you.';
    (globalThis as any).fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error('CORS blocked'))
      .mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: reason }) });

    try {
      const error = await ImageLoader.loadUrlToLayer(
        'https://example.com/photo.jpg'
      ).catch((e) => e);

      // The relay knows why it failed (bot wall, page without a photo, size…);
      // the user must see that, not "the host blocked access".
      expect(error.message).toBe(reason);
    } finally {
      (globalThis as any).location = originalLocation;
    }
  });

  it('tells the user when the link is a page, not an image', async () => {
    const error = await ImageLoader.loadUrlToLayer(
      'https://unsplash.com/photos/body-of-water-during-daytime-eXHeq48Z-Q4'
    ).catch((e) => e);

    expect(error.message).toContain('web page');
    expect(error.message).toContain('Copy image address');
  });

  it('keeps the CORS wording for a real image URL', async () => {
    const error = await ImageLoader.loadUrlToLayer('https://example.com/photo.jpg').catch((e) => e);

    expect(error.message).toContain('blocked access');
    expect(error.message).not.toContain('web page');
  });

  it('does not attempt any proxy for data URLs', async () => {
    const error = await ImageLoader.loadUrlToLayer(
      'data:image/png;base64,iVBORw0KGgo=',
      'inline'
    ).catch((e) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain('Could not load image');
    expect(FakeImage.instances.some((img) => img.src.includes('images.weserv.nl'))).toBe(false);
  });
});
