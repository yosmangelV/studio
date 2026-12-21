import { describe, expect, it } from 'vitest';
import { FACE_LANDMARK } from './face-landmarks';
import { compositeOverlay, meanLuma, sampleSkinTone, shave } from './image-ops';
import { binarize, createMask, dilate } from './masks';
import { BACKGROUND, HAIR, pixel, SKIN, solidOverlay, syntheticScene } from './testing/synthetic-scene';
import { Similarity } from './types';

const IDENTITY: Similarity = { a: 1, b: 0, tx: 0, ty: 0 };
const RED = { r: 255, g: 0, b: 0 };

describe('meanLuma', () => {
  it('averages only masked pixels and returns 0 for an empty mask', () => {
    const scene = syntheticScene();
    expect(meanLuma(scene.image, scene.faceSkinMask)).toBeGreaterThan(150);
    expect(meanLuma(scene.image, createMask(scene.image.width, scene.image.height))).toBe(0);
  });
});

describe('sampleSkinTone', () => {
  const scene = syntheticScene();
  const lm = scene.landmarks;

  it('takes the median skin colour, ignoring hair', () => {
    const tone = sampleSkinTone(scene.image, scene.faceSkinMask, scene.hairMask, lm[FACE_LANDMARK.noseTip], 8);
    expect(tone).not.toBeNull();
    expect(Math.abs((tone?.r ?? 0) - SKIN.r)).toBeLessThanOrEqual(10);
  });

  it('returns null when the disc has no usable skin', () => {
    const top = { x: lm[FACE_LANDMARK.foreheadTop].x, y: lm[FACE_LANDMARK.foreheadTop].y - 15 };
    expect(sampleSkinTone(scene.image, scene.faceSkinMask, scene.hairMask, top, 5)).toBeNull();
  });
});

describe('shave', () => {
  const options = { featherRadius: 3, shading: 0.12 };

  it('never changes pixels further than the feather radius from hair', () => {
    const scene = syntheticScene({ longHair: true });
    const out = shave(scene.image, scene.hairMask, scene.head, SKIN, options);
    const near = dilate(binarize(scene.hairMask), options.featherRadius);
    for (let i = 0; i < near.data.length; i++) {
      if (near.data[i] !== 0) continue;
      for (let c = 0; c < 4; c++) expect(out.data[i * 4 + c]).toBe(scene.image.data[i * 4 + c]);
    }
  });

  it('turns hair inside the head into skin tone', () => {
    const scene = syntheticScene();
    const top = scene.landmarks[FACE_LANDMARK.foreheadTop];
    const x = Math.round(top.x);
    const y = Math.round(top.y) - 8;
    expect(pixel(scene.image, x, y)).toEqual(HAIR);
    const after = pixel(shave(scene.image, scene.hairMask, scene.head, SKIN, options), x, y);
    expect(after.r).toBeGreaterThan(150);
    expect(after.r).toBeLessThanOrEqual(SKIN.r);
  });

  it('case F: turns long hair outside the head into background, not skin', () => {
    const scene = syntheticScene({ longHair: true });
    const out = shave(scene.image, scene.hairMask, scene.head, SKIN, options);
    // Middle of the long-hair band on the image-right side, away from the soft edge.
    const y = 130;
    const isHair = (px: number): boolean => scene.hairMask.data[y * scene.image.width + px] === 1;
    let start = Math.round(scene.head.cx);
    while (!isHair(start)) start++;
    let end = start;
    while (isHair(end + 1)) end++;
    expect(end - start).toBeGreaterThan(2 * options.featherRadius);
    const x = Math.round((start + end) / 2);
    expect(pixel(scene.image, x, y)).toEqual(HAIR);
    expect(pixel(out, x, y)).toEqual(BACKGROUND);
  });
});

describe('compositeOverlay', () => {
  it('paints the overlay where it lands and leaves the rest alone', () => {
    const scene = syntheticScene();
    const t: Similarity = { a: 1, b: 0, tx: 10, ty: 10 };
    const out = compositeOverlay(scene.image, solidOverlay(5, RED), t, null);
    expect(pixel(out, 12, 12)).toEqual(RED);
    expect(pixel(out, 30, 30)).toEqual(pixel(scene.image, 30, 30));
  });

  it('never writes protected pixels', () => {
    const scene = syntheticScene();
    const protect = createMask(scene.image.width, scene.image.height);
    protect.data[2 * scene.image.width + 2] = 1;
    const out = compositeOverlay(scene.image, solidOverlay(10, RED), IDENTITY, protect);
    expect(pixel(out, 2, 2)).toEqual(pixel(scene.image, 2, 2));
    expect(pixel(out, 3, 2)).toEqual(RED);
  });

  it('a cut over a transparent selfie pixel stays visible (source-over alpha)', () => {
    const base = { width: 2, height: 2, data: new Uint8ClampedArray(2 * 2 * 4) }; // fully transparent
    const out = compositeOverlay(base, solidOverlay(2, RED), IDENTITY, null);
    expect(Array.from(out.data.slice(0, 4))).toEqual([255, 0, 0, 255]);
  });

  it('a half-transparent cut over a transparent pixel keeps its colour and its alpha', () => {
    const base = { width: 2, height: 2, data: new Uint8ClampedArray(2 * 2 * 4) };
    const out = compositeOverlay(base, solidOverlay(2, RED, 128), IDENTITY, null);
    expect(Array.from(out.data.slice(0, 4))).toEqual([255, 0, 0, 128]);
  });

  it('a transparent overlay changes nothing', () => {
    const scene = syntheticScene();
    const out = compositeOverlay(scene.image, solidOverlay(20, RED, 0), IDENTITY, null);
    expect(out.data).toEqual(scene.image.data);
  });

  it('a degenerate transform changes nothing', () => {
    const scene = syntheticScene();
    const out = compositeOverlay(scene.image, solidOverlay(20, RED), { a: 0, b: 0, tx: 0, ty: 0 }, null);
    expect(out.data).toEqual(scene.image.data);
  });

  it('does not mutate its inputs', () => {
    const scene = syntheticScene();
    const before = scene.image.data.slice();
    compositeOverlay(scene.image, solidOverlay(20, RED), IDENTITY, null);
    expect(scene.image.data).toEqual(before);
  });
});
