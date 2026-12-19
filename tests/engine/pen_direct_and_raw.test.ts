import { describe, it, expect } from 'vitest';
import { PenTool } from '../../src/core/tools/PenTool';
import { Layer } from '../../src/core/Layer';
import { extractLargestEmbeddedJpeg, extractRawPreview } from '../../src/core/io/rawImport';
import { detectExtraFormat } from '../../src/core/io/imageFormats';

function makeDummyJpeg(payloadSize: number, fillByte = 0x55): Uint8Array {
  // Valid minimal JPEG framing: SOI + APP0 (length 4) + SOS (length 4) + payload + EOI
  const header = [
    0xff, 0xd8,             // SOI
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, // APP0
    0xff, 0xda, 0x00, 0x04, 0x00, 0x00, // SOS
  ];
  const out = new Uint8Array(header.length + payloadSize + 2);
  out.set(header, 0);
  out.fill(fillByte, header.length, header.length + payloadSize);
  out[out.length - 2] = 0xff;
  out[out.length - 1] = 0xd9; // EOI
  return out;
}

describe('PenTool direct selection & Bezier handle editing', () => {
  const layer = new Layer({ name: 'Test', width: 200, height: 200 });

  it('moves an existing anchor along with its control handles', () => {
    const pen = new PenTool();
    pen.onPointerDown(20, 30, layer);
    pen.onPointerMove(40, 30, layer); // pull cp2 to (40,30), cp1 to (0,30)
    pen.onPointerUp(layer);

    pen.setPointerOptions({ tolerance: 10 });
    pen.onPointerDown(20, 30, layer);
    expect(pen.dragMode).toBe('anchor');
    pen.onPointerMove(50, 70, layer);
    pen.onPointerUp(layer);

    expect(pen.anchors).toHaveLength(1);
    expect(pen.anchors[0].x).toBe(50);
    expect(pen.anchors[0].y).toBe(70);
    expect(pen.anchors[0].cp2).toEqual({ x: 70, y: 70 });
    expect(pen.anchors[0].cp1).toEqual({ x: 30, y: 70 });
  });

  it('drags Bezier handles symmetrically by default and breaks them with Alt', () => {
    const pen = new PenTool();
    pen.onPointerDown(100, 100, layer);
    pen.onPointerMove(130, 100, layer);
    pen.onPointerUp(layer);

    // Drag cp2 symmetrically
    pen.setPointerOptions({ tolerance: 10, breakHandle: false });
    pen.onPointerDown(130, 100, layer);
    expect(pen.dragMode).toBe('cp2');
    pen.onPointerMove(100, 140, layer);
    pen.onPointerUp(layer);
    expect(pen.anchors[0].cp2).toEqual({ x: 100, y: 140 });
    expect(pen.anchors[0].cp1).toEqual({ x: 100, y: 60 });

    // Break handle with Alt
    pen.setPointerOptions({ tolerance: 10, breakHandle: true });
    pen.onPointerDown(100, 140, layer);
    pen.onPointerMove(120, 150, layer);
    pen.onPointerUp(layer);
    expect(pen.anchors[0].cp2).toEqual({ x: 120, y: 150 });
    expect(pen.anchors[0].cp1).toEqual({ x: 100, y: 60 });
  });

  it('still closes an open path when clicking anchor 0 with 3+ anchors', () => {
    const pen = new PenTool();
    pen.onPointerDown(10, 10, layer);
    pen.onPointerUp(layer);
    pen.onPointerDown(80, 10, layer);
    pen.onPointerUp(layer);
    pen.onPointerDown(45, 80, layer);
    pen.onPointerUp(layer);

    pen.setPointerOptions({ tolerance: 10 });
    pen.onPointerDown(12, 12, layer);
    expect(pen.closed).toBe(true);
    expect(pen.anchors).toHaveLength(3);
  });
});

describe('RAW / DNG embedded JPEG preview extraction', () => {
  it('detects RAW extensions before TIFF magic bytes', () => {
    const tiffHeader = new Uint8Array([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00]);
    expect(detectExtraFormat(tiffHeader, 'IMG_0001.DNG', '')).toBe('raw');
    expect(detectExtraFormat(tiffHeader, 'DSC_1234.NEF', '')).toBe('raw');
    expect(detectExtraFormat(tiffHeader, 'photo.cr2', '')).toBe('raw');
    expect(detectExtraFormat(tiffHeader, 'scan.tiff', 'image/tiff')).toBe('tiff');
  });

  it('extracts the largest embedded JPEG preview and ignores tiny thumbnails', () => {
    const thumb = makeDummyJpeg(200, 0x11);
    const full = makeDummyJpeg(10_000, 0xaa);
    const container = new Uint8Array(64 + thumb.length + 128 + full.length + 32);
    container.set(thumb, 64);
    container.set(full, 64 + thumb.length + 128);

    const extracted = extractLargestEmbeddedJpeg(container);
    expect(extracted).not.toBeNull();
    expect(extracted!.length).toBe(full.length);
    expect(extracted![14]).toBe(0xaa);

    const preview = extractRawPreview(container);
    expect(preview?.isThumbnailOnly).toBe(false);
    expect(preview?.blob.type).toBe('image/jpeg');
  });

  it('returns null when no embedded JPEG stream exists', () => {
    expect(extractLargestEmbeddedJpeg(new Uint8Array(128).fill(0x00))).toBeNull();
    expect(extractRawPreview(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });
});
