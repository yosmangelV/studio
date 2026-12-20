import { describe, expect, it } from 'vitest';
import { binarize, boxBlur, createMask, dilate, featherMask } from './masks';
import { Mask } from './types';

function dot(size: number, x: number, y: number): Mask {
  const m = createMask(size, size);
  m.data[y * size + x] = 1;
  return m;
}

function nonZeroBounds(m: Mask): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      if (m.data[y * m.width + x] > 0) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
  }
  return { minX, maxX, minY, maxY };
}

describe('binarize', () => {
  it('splits at the threshold, inclusive', () => {
    const m = { width: 3, height: 1, data: new Float32Array([0.2, 0.5, 0.9]) };
    expect(Array.from(binarize(m).data)).toEqual([0, 1, 1]);
  });
});

describe('dilate', () => {
  it('grows a dot into a square of side 2r + 1', () => {
    expect(nonZeroBounds(dilate(dot(21, 10, 10), 3))).toEqual({ minX: 7, maxX: 13, minY: 7, maxY: 13 });
  });

  it('clips at the borders', () => {
    expect(nonZeroBounds(dilate(dot(10, 0, 0), 2))).toEqual({ minX: 0, maxX: 2, minY: 0, maxY: 2 });
  });

  it('radius 0 copies without sharing memory', () => {
    const m = dot(5, 2, 2);
    const out = dilate(m, 0);
    out.data[0] = 1;
    expect(m.data[0]).toBe(0);
  });
});

describe('boxBlur', () => {
  it('spreads a dot at most r pixels', () => {
    expect(nonZeroBounds(boxBlur(dot(21, 10, 10), 3))).toEqual({ minX: 7, maxX: 13, minY: 7, maxY: 13 });
  });

  it('keeps the total away from the borders', () => {
    const out = boxBlur(dot(21, 10, 10), 2);
    expect(out.data.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 5);
  });

  it('leaves a uniform mask unchanged', () => {
    const out = boxBlur(createMask(8, 8, 1), 3);
    for (const v of out.data) expect(v).toBeCloseTo(1, 6);
  });
});

describe('featherMask', () => {
  it('never reaches past dilate(mask, r)', () => {
    const m = createMask(30, 30);
    for (let y = 5; y < 12; y++) for (let x = 8; x < 20; x++) m.data[y * 30 + x] = 0.8;
    const r = 3;
    const feathered = featherMask(m, r);
    const grown = dilate(binarize(m), r);
    for (let i = 0; i < m.data.length; i++) {
      if (grown.data[i] === 0) expect(feathered.data[i]).toBe(0);
    }
  });
});
