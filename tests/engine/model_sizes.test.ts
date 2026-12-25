import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RUNTIME_VERSION } from '../../src/core/ai/mediaPipeTasks';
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

  it('name the engine version that is installed', () => {
    const installed = readFileSync(resolve(__dirname, '../../node_modules/@mediapipe/tasks-vision/package.json'), 'utf8');
    expect(RUNTIME_VERSION).toBe(JSON.parse(installed).version);
  });
});
