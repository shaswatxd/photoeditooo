import { readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODEL_BYTES } from '../../src/core/ai/modelSizes';

describe('model sizes', () => {
  it('match the files in public/models', () => {
    const dir = resolve(__dirname, '../../public/models');
    const actual = Object.fromEntries(
      readdirSync(dir)
        .filter((name) => /\.(tflite|onnx)$/.test(name))
        .map((name) => [name, statSync(resolve(dir, name)).size])
    );
    expect(MODEL_BYTES).toEqual(actual);
  });
});
