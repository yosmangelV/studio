import { describe, expect, it } from 'vitest';
import { FACE_LANDMARK } from './face-landmarks';
import { createMask } from './masks';
import { pixel, solidOverlay, syntheticScene } from './testing/synthetic-scene';
import { renderTryOn, TryOnInput } from './try-on';
import { HaircutAnchors, RgbaImage } from './types';

const RED = { r: 255, g: 0, b: 0 };
const ANCHORS: HaircutAnchors = {
  leftTemple: { x: 0.1, y: 0.8 },
  rightTemple: { x: 0.9, y: 0.8 },
  hairlineTop: { x: 0.5, y: 0.6 },
};

function input(overrides: Partial<TryOnInput> = {}, sceneOptions = {}): TryOnInput {
  const scene = syntheticScene(sceneOptions);
  return {
    selfie: scene.image,
    landmarks: scene.landmarks,
    hairMask: scene.hairMask,
    faceSkinMask: scene.faceSkinMask,
    // Opaque everywhere and tall enough to reach past the brows: the worst case for the face.
    overlay: solidOverlay(40, RED),
    anchors: ANCHORS,
    ...overrides,
  };
}

function expectFaceUntouched(before: RgbaImage, after: RgbaImage, protectedFace: { data: Float32Array }): number {
  let checked = 0;
  for (let i = 0; i < protectedFace.data.length; i++) {
    if (protectedFace.data[i] < 0.5) continue;
    for (let c = 0; c < 4; c++) expect(after.data[i * 4 + c]).toBe(before.data[i * 4 + c]);
    checked++;
  }
  return checked;
}

describe('renderTryOn', () => {
  it('case E: applies the cut and keeps the face from the brows down bit-identical', () => {
    const tryOn = input();
    const result = renderTryOn(tryOn);
    if (result.kind !== 'ok') throw new Error(result.kind);

    expect(expectFaceUntouched(tryOn.selfie, result.image, result.protectedFace)).toBeGreaterThan(1000);
    const top = tryOn.landmarks[FACE_LANDMARK.foreheadTop];
    expect(pixel(result.image, Math.round(top.x), Math.round(top.y) - 5)).toEqual(RED);
  });

  it('keeps the invariant with long hair and a tilted head', () => {
    const tryOn = input({}, { longHair: true, face: { cx: 100, cy: 130, width: 90, height: 110, rollRadians: 0.15 } });
    const result = renderTryOn(tryOn);
    if (result.kind !== 'ok') throw new Error(result.kind);
    expect(expectFaceUntouched(tryOn.selfie, result.image, result.protectedFace)).toBeGreaterThan(1000);
  });

  it('case G: an already shaved head skips the shave and still gets the cut', () => {
    const tryOn = input({}, { topHair: false });
    const result = renderTryOn(tryOn);
    if (result.kind !== 'ok') throw new Error(result.kind);
    const top = tryOn.landmarks[FACE_LANDMARK.foreheadTop];
    expect(pixel(result.image, Math.round(top.x), Math.round(top.y) - 5)).toEqual(RED);
  });

  it('reports no-skin-sample when neither forehead nor cheek shows skin', () => {
    const base = input();
    const noSkin = createMask(base.selfie.width, base.selfie.height);
    expect(renderTryOn({ ...base, faceSkinMask: noSkin }).kind).toBe('no-skin-sample');
  });

  it('reports bad-anchors when the overlay anchors coincide', () => {
    const p = { x: 0.5, y: 0.5 };
    expect(renderTryOn(input({ anchors: { leftTemple: p, rightTemple: p, hairlineTop: p } })).kind).toBe('bad-anchors');
  });

  it('does not mutate the selfie', () => {
    const tryOn = input();
    const before = tryOn.selfie.data.slice();
    renderTryOn(tryOn);
    expect(tryOn.selfie.data).toEqual(before);
  });
});
