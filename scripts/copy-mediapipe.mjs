/**
 * Copies the MediaPipe vision WASM runtime into public/ so it is served from
 * our own origin (strict CSP forbids loading it from a CDN).
 *
 * Only the classic (non-module) build is copied — that is what
 * FilesetResolver.forVisionTasks(basePath) requests by default.
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(here, '..');

const sourceDir = resolve(projectRoot, 'node_modules/@mediapipe/tasks-vision/wasm');
const targetDir = resolve(projectRoot, 'public/mediapipe/wasm');

const FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

if (!existsSync(sourceDir)) {
  console.warn('[mediapipe] tasks-vision package not installed, skipping wasm copy');
  process.exit(0);
}

mkdirSync(targetDir, { recursive: true });

for (const file of FILES) {
  const from = resolve(sourceDir, file);
  if (!existsSync(from)) {
    console.warn(`[mediapipe] missing ${file}, skipping`);
    continue;
  }
  copyFileSync(from, resolve(targetDir, file));
}

console.log('[mediapipe] wasm runtime ready in public/mediapipe/wasm');
