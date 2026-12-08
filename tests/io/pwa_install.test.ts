import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { registerPwaFileLaunchConsumer } from '../../src/hooks/usePwaInstall';

describe('PWA manifest and OS file handler', () => {
  it('declares standalone mode, icons, and image/PSD file_handlers in manifest.webmanifest', () => {
    const manifestPath = path.resolve(process.cwd(), 'public/manifest.webmanifest');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      display: string;
      icons: Array<{ src: string; sizes: string }>;
      file_handlers: Array<{ action: string; accept: Record<string, string[]> }>;
    };

    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
    expect(manifest.file_handlers).toBeDefined();
    expect(manifest.file_handlers[0]?.accept['image/png']).toContain('.png');
    expect(manifest.file_handlers[0]?.accept['image/vnd.adobe.photoshop']).toContain('.psd');
    expect(manifest.file_handlers[0]?.accept['application/json']).toContain('.photoeditooo');
  });

  it('delivers files from window.launchQueue to the consumer callback', async () => {
    let capturedConsumer: ((params: { files?: Array<{ getFile: () => Promise<File> }> }) => Promise<void> | void) | null = null;
    vi.stubGlobal('window', {
      launchQueue: {
        setConsumer: (fn: (params: { files?: Array<{ getFile: () => Promise<File> }> }) => Promise<void> | void) => {
          capturedConsumer = fn;
        },
      },
    });

    try {
      const onFile = vi.fn();
      const registered = registerPwaFileLaunchConsumer(onFile);
      expect(registered).toBe(true);
      expect(capturedConsumer).toBeTruthy();

      const sampleFile = new File([new Uint8Array([1, 2, 3])], 'launch-test.png', { type: 'image/png' });
      await capturedConsumer!({
        files: [{ getFile: async () => sampleFile }],
      });

      expect(onFile).toHaveBeenCalledTimes(1);
      expect(onFile).toHaveBeenCalledWith(sampleFile);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
