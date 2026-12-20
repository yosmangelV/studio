import { describe, expect, it } from 'vitest';
import { FACE_LANDMARK_COUNT, FACE_OVAL } from './face-landmarks';
import { faceSkinFromLandmarks } from './face-oval';
import { createMask } from './masks';
import { Point } from './types';

const SIZE = 100;

/** Oval landmarks on a circle of radius r around (50, 50); the rest at the centre. */
function circleLandmarks(r: number): Point[] {
  const points: Point[] = Array.from({ length: FACE_LANDMARK_COUNT }, () => ({ x: 50, y: 50 }));
  FACE_OVAL.forEach((index, k) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * k) / FACE_OVAL.length;
    points[index] = { x: 50 + r * Math.cos(angle), y: 50 + r * Math.sin(angle) };
  });
  return points;
}

function count(mask: { data: Float32Array }): number {
  return mask.data.reduce((sum, v) => sum + (v >= 0.5 ? 1 : 0), 0);
}

describe('faceSkinFromLandmarks', () => {
  it('fills the face oval and nothing outside it', () => {
    const skin = faceSkinFromLandmarks(circleLandmarks(30), createMask(SIZE, SIZE));
    expect(skin.data[50 * SIZE + 50]).toBe(1);
    expect(skin.data[50 * SIZE + 85]).toBe(0);
    expect(skin.data[5 * SIZE + 50]).toBe(0);
    // Area of a 36-gon inscribed in r = 30 is about 2800 px.
    expect(count(skin)).toBeGreaterThan(2650);
    expect(count(skin)).toBeLessThan(2900);
  });

  it('leaves hair over the forehead out of the skin', () => {
    const hair = createMask(SIZE, SIZE);
    for (let y = 20; y < 35; y++) for (let x = 0; x < SIZE; x++) hair.data[y * SIZE + x] = 1;
    const skin = faceSkinFromLandmarks(circleLandmarks(30), hair);
    expect(skin.data[30 * SIZE + 50]).toBe(0);
    expect(skin.data[50 * SIZE + 50]).toBe(1);
  });

  it('clips an oval that runs past the image edges', () => {
    // r = 80 around the centre covers even the corners (70.7 px away).
    const skin = faceSkinFromLandmarks(circleLandmarks(80), createMask(SIZE, SIZE));
    expect(count(skin)).toBe(SIZE * SIZE);
  });
});
