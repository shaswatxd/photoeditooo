import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  ImageLoader,
  ProxyConsentRequiredError,
} from '../../src/core/io/ImageLoader';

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
      // Every request fails, simulating a host that blocks CORS and a proxy
      // that cannot fetch the image either.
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

  it('never contacts a third-party proxy without explicit consent', async () => {
    const error = await ImageLoader.loadUrlToLayer('https://example.com/photo.jpg').catch(
      (e) => e
    );

    expect(error).toBeInstanceOf(ProxyConsentRequiredError);
    expect(error.sourceUrl).toBe('https://example.com/photo.jpg');

    const requestedUrls = FakeImage.instances.map((img) => img.src);
    expect(requestedUrls.every((url) => !url.includes('images.weserv.nl'))).toBe(true);
    expect(requestedUrls).toContain('https://example.com/photo.jpg');
  });

  it('uses the proxy only after the caller opts in, and reports failure honestly', async () => {
    const error = await ImageLoader.loadUrlToLayer('https://example.com/photo.jpg', 'photo', {
      allowThirdPartyProxy: true,
    }).catch((e) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain('through the proxy');

    const requestedUrls = FakeImage.instances.map((img) => img.src);
    expect(
      requestedUrls.some((url) => url.includes('images.weserv.nl') && url.includes('photo.jpg'))
    ).toBe(true);
  });

  it('does not attempt the proxy for data URLs', async () => {
    const error = await ImageLoader.loadUrlToLayer(
      'data:image/png;base64,iVBORw0KGgo=',
      'inline'
    ).catch((e) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain('Could not load image');
    expect(FakeImage.instances.some((img) => img.src.includes('images.weserv.nl'))).toBe(false);
  });
});
