import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReadyTemplate } from '../../src/core/templates';

/** Stands in for the browser's Image: a download ends when the test says so. */
class FakeImage {
  static all: FakeImage[] = [];
  url = '';
  stopped = false;
  finish!: () => void;
  fail!: (err: Error) => void;
  private done = new Promise<void>((resolve, reject) => {
    this.finish = resolve;
    this.fail = reject;
  });
  constructor() {
    FakeImage.all.push(this);
  }
  set src(value: string) {
    if (value) this.url = value;
    else {
      this.stopped = true;
      this.fail(new Error('stopped'));
    }
  }
  decode() {
    return this.done;
  }
}

const tpl = (photo: string) => ({ id: photo, photo }) as unknown as ReadyTemplate;
const settle = () => new Promise((r) => setTimeout(r, 0));
const requests = () => FakeImage.all.map((i) => i.url);

describe('card photos while a project opens', () => {
  beforeEach(() => {
    vi.resetModules();
    FakeImage.all = [];
    vi.stubGlobal('Image', FakeImage);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('stop for the full photo and start over once it has arrived', async () => {
    const { loadTemplateAssets, loadTemplatePreview } = await import('../../src/core/templates');
    let cardReady = false;
    const card = loadTemplatePreview(tpl('/stock/a.jpg')).then(() => (cardReady = true));
    await settle();
    const opening = loadTemplateAssets(tpl('/stock/b.jpg'));
    await settle();
    expect(FakeImage.all[0].stopped).toBe(true);
    expect(requests()).toEqual(['/stock/thumbs/a.jpg', '/stock/b.jpg']);
    expect(cardReady).toBe(false);

    FakeImage.all[1].finish();
    await opening;
    await settle();
    expect(requests()[2]).toBe('/stock/thumbs/a.jpg');
    FakeImage.all[2].finish();
    await card;
    expect(cardReady).toBe(true);
  });

  it('start over when the full photo fails too', async () => {
    const { loadTemplateAssets, loadTemplatePreview } = await import('../../src/core/templates');
    void loadTemplatePreview(tpl('/stock/a.jpg'));
    await settle();
    const opening = loadTemplateAssets(tpl('/stock/b.jpg'));
    await settle();
    FakeImage.all[1].fail(new Error('offline'));
    await expect(opening).rejects.toThrow('offline');
    await settle();
    expect(requests()[2]).toBe('/stock/thumbs/a.jpg');
  });

  it('report a card photo that is really broken instead of asking forever', async () => {
    const { loadTemplatePreview } = await import('../../src/core/templates');
    const card = loadTemplatePreview(tpl('/stock/a.jpg'));
    await settle();
    FakeImage.all[0].fail(new Error('404'));
    await expect(card).rejects.toThrow('404');
    expect(FakeImage.all).toHaveLength(1);
  });
});
