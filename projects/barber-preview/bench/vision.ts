import { FaceLandmarker, FilesetResolver, ImageSegmenter, MPMask } from '@mediapipe/tasks-vision';
import { createMask } from '../src/app/domain/masks';
import { Mask, Point } from '../src/app/domain/types';

/** hair_segmenter categories: 0 background, 1 hair. */
const HAIR = 1;

export interface Analysis {
  /** Landmarks in pixels, one array per face. */
  readonly faces: Point[][];
  readonly hairMask: Mask;
  readonly faceMs: number;
  readonly segmentMs: number;
}

export interface Analyzer {
  readonly delegate: 'GPU' | 'CPU';
  analyze(source: HTMLCanvasElement): Analysis;
}

/** MediaPipe served from our own origin (see scripts/fetch-mediapipe.mjs). */
export async function createAnalyzer(base = '/mediapipe'): Promise<Analyzer> {
  const fileset = await FilesetResolver.forVisionTasks(`${base}/wasm`);
  try {
    return await build(fileset, base, 'GPU');
  } catch {
    return build(fileset, base, 'CPU');
  }
}

async function build(
  fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
  base: string,
  delegate: 'GPU' | 'CPU',
): Promise<Analyzer> {
  const face = await FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: `${base}/models/face_landmarker.task`, delegate },
    runningMode: 'IMAGE',
    numFaces: 2,
  });
  const segmenter = await ImageSegmenter.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: `${base}/models/hair_segmenter.tflite`, delegate },
    runningMode: 'IMAGE',
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });

  return {
    delegate,
    analyze(source) {
      const { width, height } = source;
      const t0 = performance.now();
      const faces = face.detect(source).faceLandmarks.map((lm) => lm.map((p) => ({ x: p.x * width, y: p.y * height })));
      const t1 = performance.now();

      let hairMask = createMask(width, height);
      // Masks are only valid inside the callback: copy them out.
      segmenter.segment(source, (result) => {
        const hair = result.confidenceMasks?.[HAIR];
        if (hair) hairMask = toMask(hair, width, height);
      });
      const t2 = performance.now();

      return { faces, hairMask, faceMs: t1 - t0, segmentMs: t2 - t1 };
    },
  };
}

/** Copies an MPMask, resampling (nearest) if its size differs from the image. */
function toMask(mask: MPMask, width: number, height: number): Mask {
  const src = mask.getAsFloat32Array();
  if (mask.width === width && mask.height === height) return { width, height, data: src.slice() };
  const out = createMask(width, height);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(mask.height - 1, Math.floor((y * mask.height) / height));
    for (let x = 0; x < width; x++) {
      const sx = Math.min(mask.width - 1, Math.floor((x * mask.width) / width));
      out.data[y * width + x] = src[sy * mask.width + sx];
    }
  }
  return out;
}
