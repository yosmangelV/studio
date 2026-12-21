// Copies the MediaPipe WASM runtime from node_modules and downloads the two
// models into projects/barber-preview/public/mediapipe, so the app serves them
// from its own domain (no third-party CDN). The output is git-ignored.
//
// Usage: node projects/barber-preview/scripts/fetch-mediapipe.mjs
import { copyFile, mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '../../..');
const out = join(here, '../public/mediapipe');

const MODELS = {
  'face_landmarker.task':
    'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task',
  // Hair only (0 background, 1 hair), 512x512, ~0.8 MB. Face skin comes from the face oval landmarks.
  'hair_segmenter.tflite':
    'https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/latest/hair_segmenter.tflite',
};

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function copyWasm() {
  const src = join(repoRoot, 'node_modules/@mediapipe/tasks-vision/wasm');
  const dst = join(out, 'wasm');
  await mkdir(dst, { recursive: true });
  for (const file of await readdir(src)) {
    if (file.startsWith('vision_wasm')) await copyFile(join(src, file), join(dst, file));
  }
  console.log(`wasm  -> ${dst}`);
}

async function downloadModels() {
  const dst = join(out, 'models');
  await mkdir(dst, { recursive: true });
  for (const [name, url] of Object.entries(MODELS)) {
    const target = join(dst, name);
    if (await exists(target)) {
      console.log(`model ${name} already there`);
      continue;
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    // Write to a temporary file and rename it only when complete, so a failed
    // write never leaves a truncated model that the next run would skip.
    const partial = `${target}.partial`;
    try {
      await writeFile(partial, bytes);
      await rename(partial, target);
    } catch (error) {
      await rm(partial, { force: true });
      throw error;
    }
    console.log(`model ${name} ${(bytes.length / 1e6).toFixed(1)} MB`);
  }
}

await copyWasm();
await downloadModels();
