import { FACE_LANDMARK } from './face-landmarks';
import { estimateHeadEllipse, fitSimilarity, rollAngle } from './geometry';
import { cloneImage, compositeOverlay, DEFAULT_SHAVE, sampleSkinTone, shave, ShaveOptions } from './image-ops';
import { binarize, createMask, dilate } from './masks';
import { HaircutAnchors, Mask, Point, RgbaImage } from './types';

export interface TryOnInput {
  readonly selfie: RgbaImage;
  /** Landmarks in selfie pixels (MediaPipe 478-point mesh). */
  readonly landmarks: readonly Point[];
  readonly hairMask: Mask;
  readonly faceSkinMask: Mask;
  readonly overlay: RgbaImage;
  readonly anchors: HaircutAnchors;
  readonly shave?: ShaveOptions;
}

export type TryOnResult =
  | { readonly kind: 'ok'; readonly image: RgbaImage; readonly protectedFace: Mask }
  | { readonly kind: 'no-skin-sample' }
  | { readonly kind: 'bad-anchors' };

/** Below this share of hair pixels the head counts as already shaved (case G). */
const MIN_HAIR_SHARE = 0.001;

/** Smallest skin-sampling disc, in pixels. */
const MIN_SAMPLE_RADIUS = 4;

/**
 * Full try-on: shave the head, then lay the haircut on it. The face from the
 * brows down (outside the hair's soft edge) comes out bit-identical.
 */
export function renderTryOn(input: TryOnInput): TryOnResult {
  const options = input.shave ?? DEFAULT_SHAVE;
  const { selfie, landmarks, hairMask, faceSkinMask } = input;

  const toBase = fitSimilarity(overlayAnchorPixels(input.overlay, input.anchors), faceAnchorPixels(landmarks));
  if (toBase === null) return { kind: 'bad-anchors' };

  let shaved = cloneImage(selfie);
  if (hairShare(hairMask) >= MIN_HAIR_SHARE) {
    const skin = sampleForeheadThenCheek(selfie, faceSkinMask, hairMask, landmarks);
    if (skin === null) return { kind: 'no-skin-sample' };
    shaved = shave(selfie, hairMask, estimateHeadEllipse(landmarks), skin, options);
  }

  const protectedFace = protectedFaceMask(faceSkinMask, hairMask, landmarks, options.featherRadius);
  return { kind: 'ok', image: compositeOverlay(shaved, input.overlay, toBase, protectedFace), protectedFace };
}

/**
 * Face skin from the brow line down, minus anything within `featherRadius`
 * of hair. Nothing in the pipeline may write these pixels.
 */
export function protectedFaceMask(faceSkin: Mask, hair: Mask, landmarks: readonly Point[], featherRadius: number): Mask {
  const nearHair = dilate(binarize(hair), featherRadius);
  const brow = midpoint(landmarks[FACE_LANDMARK.browLeft], landmarks[FACE_LANDMARK.browRight]);
  const roll = rollAngle(landmarks);
  const down = { x: -Math.sin(roll), y: Math.cos(roll) };

  const out = createMask(faceSkin.width, faceSkin.height);
  for (let y = 0; y < faceSkin.height; y++) {
    for (let x = 0; x < faceSkin.width; x++) {
      const i = y * faceSkin.width + x;
      const belowBrows = (x - brow.x) * down.x + (y - brow.y) * down.y > 0;
      if (belowBrows && faceSkin.data[i] >= 0.5 && nearHair.data[i] === 0) out.data[i] = 1;
    }
  }
  return out;
}

function sampleForeheadThenCheek(image: RgbaImage, faceSkin: Mask, hair: Mask, lm: readonly Point[]) {
  const faceWidth = distance(lm[FACE_LANDMARK.faceLeft], lm[FACE_LANDMARK.faceRight]);
  // The disc must be able to hold `sampleSkinTone`'s 20 samples even on the
  // smallest face `checkSelfie` accepts: radius 4 covers about 49 pixels.
  const radius = Math.max(MIN_SAMPLE_RADIUS, faceWidth * 0.06);
  const brows = midpoint(lm[FACE_LANDMARK.browLeft], lm[FACE_LANDMARK.browRight]);
  const forehead = midpoint(brows, lm[FACE_LANDMARK.foreheadTop]);
  const cheek = midpoint(lm[FACE_LANDMARK.eyeOuterLeft], lm[FACE_LANDMARK.noseTip]);
  return (
    sampleSkinTone(image, faceSkin, hair, forehead, radius) ?? sampleSkinTone(image, faceSkin, hair, cheek, radius)
  );
}

function overlayAnchorPixels(overlay: RgbaImage, anchors: HaircutAnchors): Point[] {
  const px = (p: Point): Point => ({ x: p.x * (overlay.width - 1), y: p.y * (overlay.height - 1) });
  return [px(anchors.leftTemple), px(anchors.rightTemple), px(anchors.hairlineTop)];
}

function faceAnchorPixels(lm: readonly Point[]): Point[] {
  return [lm[FACE_LANDMARK.templeLeft], lm[FACE_LANDMARK.templeRight], lm[FACE_LANDMARK.foreheadTop]];
}

function hairShare(hair: Mask): number {
  let count = 0;
  for (const v of hair.data) if (v >= 0.5) count++;
  return count / hair.data.length;
}

function midpoint(p: Point, q: Point): Point {
  return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
}

function distance(p: Point, q: Point): number {
  return Math.hypot(q.x - p.x, q.y - p.y);
}
