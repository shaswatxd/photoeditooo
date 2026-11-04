import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { ProjectSerializer } from '../../src/core/io/ProjectSerializer';
import { ImageExporter } from '../../src/core/io/ImageExporter';

describe('File I/O and Project Serialization', () => {
  it('should serialize and deserialize a document project to JSON', () => {
    const layer1 = new Layer({ name: 'Base Layer', width: 200, height: 150 });
    const layer2 = new Layer({ name: 'Top Layer', width: 200, height: 150, opacity: 0.8 });

    const json = ProjectSerializer.serialize({
      name: 'MyProject',
      width: 200,
      height: 150,
      layers: [layer1, layer2],
    });

    expect(json).toBeTypeOf('string');
    const parsed = JSON.parse(json);
    expect(parsed.name).toBe('MyProject');
    expect(parsed.width).toBe(200);
    expect(parsed.height).toBe(150);
    expect(parsed.layers.length).toBe(2);
    expect(parsed.layers[1].opacity).toBe(0.8);
  });

  it('should format file extensions correctly for export', () => {
    expect(ImageExporter.getMimeType('png')).toBe('image/png');
    expect(ImageExporter.getMimeType('jpeg')).toBe('image/jpeg');
    expect(ImageExporter.getMimeType('webp')).toBe('image/webp');
  });

  it('safely rejects corrupted or malformed project JSON', async () => {
    await expect(ProjectSerializer.deserialize('invalid-json{{{')).rejects.toThrow('malformed JSON syntax');
    await expect(ProjectSerializer.deserialize('{"width": 800}')).rejects.toThrow('missing required project layers');
  });

  it('deserializes project JSON and restores layer metadata correctly', async () => {
    const json = JSON.stringify({
      name: 'Restored-Doc',
      width: 500,
      height: 400,
      layers: [
        {
          name: 'Layer 1',
          width: 500,
          height: 400,
          opacity: 0.75,
          blendMode: 'multiply',
          visible: true,
          locked: false,
        },
      ],
    });

    const project = await ProjectSerializer.deserialize(json);
    expect(project.name).toBe('Restored-Doc');
    expect(project.width).toBe(500);
    expect(project.height).toBe(400);
    expect(project.layers.length).toBe(1);
    expect(project.layers[0].name).toBe('Layer 1');
    expect(project.layers[0].opacity).toBe(0.75);
    expect(project.layers[0].blendMode).toBe('multiply');
  });
});
