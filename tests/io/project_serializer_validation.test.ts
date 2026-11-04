import { describe, it, expect } from 'vitest';
import { ProjectSerializer, SUPPORTED_BLEND_MODES } from '../../src/core/io/ProjectSerializer';
import { Layer } from '../../src/core/Layer';

describe('Phase 2: Project Serializer Validation & Opacity Fixes', () => {
  it('correctly parses and preserves opacity 0 (zero)', () => {
    expect(ProjectSerializer.parseOpacity(0)).toBe(0);
    expect(ProjectSerializer.parseOpacity('0')).toBe(0);
  });

  it('correctly parses and clamps fractional and edge opacity values', () => {
    expect(ProjectSerializer.parseOpacity(0.42)).toBe(0.42);
    expect(ProjectSerializer.parseOpacity(1)).toBe(1.0);
    expect(ProjectSerializer.parseOpacity(-0.5)).toBe(0);
    expect(ProjectSerializer.parseOpacity(1.5)).toBe(1.0);
    expect(ProjectSerializer.parseOpacity(null)).toBe(1.0);
    expect(ProjectSerializer.parseOpacity(undefined)).toBe(1.0);
    expect(ProjectSerializer.parseOpacity(NaN)).toBe(1.0);
  });

  it('round-trips opacity 0 through serialization and deserialization without resetting to 1', async () => {
    const layer = new Layer({ name: 'Transparent Layer', width: 200, height: 100, opacity: 0 });
    const json = ProjectSerializer.serialize({
      name: 'ZeroOpacityDoc',
      width: 200,
      height: 100,
      layers: [layer],
    });

    const parsedRaw = JSON.parse(json);
    expect(parsedRaw.layers[0].opacity).toBe(0);

    const deserialized = await ProjectSerializer.deserialize(json);
    expect(deserialized.layers[0].opacity).toBe(0);
  });

  it('validates blend modes against the supported allowlist and rejects arbitrary strings', () => {
    for (const mode of SUPPORTED_BLEND_MODES) {
      expect(ProjectSerializer.validateBlendMode(mode)).toBe(mode);
    }
    // Invalid / untrusted blend modes fall back to 'source-over'
    expect(ProjectSerializer.validateBlendMode('malicious-mode')).toBe('source-over');
    expect(ProjectSerializer.validateBlendMode(12345)).toBe('source-over');
    expect(ProjectSerializer.validateBlendMode(null)).toBe('source-over');
  });

  it('rejects project layers containing session-scoped blob: URLs', async () => {
    const json = JSON.stringify({
      name: 'BlobProject',
      width: 400,
      height: 300,
      version: '1.0.0',
      layers: [
        {
          name: 'Blob Layer',
          width: 400,
          height: 300,
          dataUrl: 'blob:http://localhost:5173/1234-5678-uuid',
        },
      ],
    });

    await expect(ProjectSerializer.deserialize(json)).rejects.toThrow(
      'session-scoped blob URLs cannot be restored'
    );
  });

  it('rejects malformed or unverified data URLs', async () => {
    const json = JSON.stringify({
      name: 'MalformedUrlProject',
      width: 400,
      height: 300,
      version: '1.0.0',
      layers: [
        {
          name: 'Bad Url Layer',
          width: 400,
          height: 300,
          dataUrl: 'javascript:alert(1)',
        },
      ],
    });

    await expect(ProjectSerializer.deserialize(json)).rejects.toThrow(
      'malformed or unsupported base64 data URL'
    );
  });

  it('rejects unsupported major versions with a descriptive error', async () => {
    const json = JSON.stringify({
      name: 'FutureProject',
      width: 400,
      height: 300,
      version: '99.0.0',
      layers: [{ name: 'L1', width: 400, height: 300 }],
    });

    await expect(ProjectSerializer.deserialize(json)).rejects.toThrow(
      'Unsupported project version'
    );
  });

  it('rejects projects exceeding maximum layer count', async () => {
    const layers = Array.from({ length: 105 }, (_, i) => ({
      name: `Layer ${i}`,
      width: 10,
      height: 10,
    }));

    const json = JSON.stringify({
      name: 'TooManyLayers',
      width: 100,
      height: 100,
      version: '1.0.0',
      layers,
    });

    await expect(ProjectSerializer.deserialize(json)).rejects.toThrow(
      'exceeds maximum layer limit'
    );
  });

  it('preserves layer visibility, lock status, offsets and coordinates correctly', async () => {
    const layer = new Layer({
      name: 'Locked Background',
      width: 300,
      height: 200,
      x: 25,
      y: -40,
      visible: false,
      locked: true,
      blendMode: 'multiply',
      opacity: 0.65,
    });

    const json = ProjectSerializer.serialize({
      name: 'MetadataDoc',
      width: 300,
      height: 200,
      layers: [layer],
    });

    const result = await ProjectSerializer.deserialize(json);
    expect(result.layers[0].visible).toBe(false);
    expect(result.layers[0].locked).toBe(true);
    expect(result.layers[0].x).toBe(25);
    expect(result.layers[0].y).toBe(-40);
    expect(result.layers[0].blendMode).toBe('multiply');
    expect(result.layers[0].opacity).toBe(0.65);
  });
});
