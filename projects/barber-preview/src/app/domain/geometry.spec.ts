import { describe, expect, it } from 'vitest';
import { FACE_LANDMARK } from './face-landmarks';
import {
  applySimilarity,
  ellipseDistance,
  estimateHeadEllipse,
  fitSimilarity,
  invertSimilarity,
  rollAngle,
} from './geometry';
import { syntheticLandmarks } from './testing/synthetic-face';
import { Point, Similarity } from './types';

const SQUARE: Point[] = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];

function similarityFrom(scale: number, radians: number, tx: number, ty: number): Similarity {
  return { a: scale * Math.cos(radians), b: scale * Math.sin(radians), tx, ty };
}

function maxError(t: Similarity, from: Point[], to: Point[]): number {
  return Math.max(...from.map((p, i) => {
    const q = applySimilarity(t, p);
    return Math.hypot(q.x - to[i].x, q.y - to[i].y);
  }));
}

describe('fitSimilarity', () => {
  it.each([
    [1, 0, 0, 0],
    [2.5, 0.3, 40, -12],
    [0.4, -1.2, 300, 150],
    [1.7, Math.PI, -50, 80],
  ])('recovers scale %d, rotation %d, translation (%d, %d) within 1 px', (s, r, tx, ty) => {
    const truth = similarityFrom(s, r, tx, ty);
    const to = SQUARE.map((p) => applySimilarity(truth, p));
    const fitted = fitSimilarity(SQUARE, to);
    expect(fitted).not.toBeNull();
    expect(maxError(fitted as Similarity, SQUARE, to)).toBeLessThan(1);
  });

  it('works with the 3 haircut anchors', () => {
    const from = [{ x: 20, y: 60 }, { x: 80, y: 60 }, { x: 50, y: 30 }];
    const truth = similarityFrom(3, 0.2, 100, 50);
    const to = from.map((p) => applySimilarity(truth, p));
    expect(maxError(fitSimilarity(from, to) as Similarity, from, to)).toBeLessThan(1);
  });

  it('averages noisy targets instead of chasing one point', () => {
    const truth = similarityFrom(2, 0.1, 10, 10);
    const to = SQUARE.map((p, i) => {
      const q = applySimilarity(truth, p);
      return i === 0 ? { x: q.x + 4, y: q.y } : q;
    });
    expect(maxError(fitSimilarity(SQUARE, to) as Similarity, SQUARE, to)).toBeLessThan(4);
  });

  it.each([
    ['one pair', [{ x: 0, y: 0 }], [{ x: 1, y: 1 }]],
    ['mismatched lengths', SQUARE, SQUARE.slice(0, 3)],
    ['coincident source points', [{ x: 5, y: 5 }, { x: 5, y: 5 }], [{ x: 0, y: 0 }, { x: 1, y: 1 }]],
  ])('returns null for %s', (_label, from, to) => {
    expect(fitSimilarity(from, to)).toBeNull();
  });
});

describe('invertSimilarity', () => {
  it('undoes the transform', () => {
    const t = similarityFrom(1.8, 0.7, 25, -40);
    const inv = invertSimilarity(t) as Similarity;
    const p = { x: 13, y: 77 };
    const back = applySimilarity(inv, applySimilarity(t, p));
    expect(back.x).toBeCloseTo(p.x, 9);
    expect(back.y).toBeCloseTo(p.y, 9);
  });

  it('returns null for a zero scale', () => {
    expect(invertSimilarity({ a: 0, b: 0, tx: 1, ty: 1 })).toBeNull();
  });
});

describe('estimateHeadEllipse', () => {
  const face = { cx: 500, cy: 500, width: 200, height: 260 };

  it('contains the forehead, chin and face sides, and reaches above the forehead', () => {
    const lm = syntheticLandmarks(face);
    const e = estimateHeadEllipse(lm);
    for (const key of ['foreheadTop', 'chin', 'faceLeft', 'faceRight'] as const) {
      expect(ellipseDistance(e, lm[FACE_LANDMARK[key]])).toBeLessThanOrEqual(1.0001);
    }
    expect(e.cy - e.ry).toBeLessThan(lm[FACE_LANDMARK.foreheadTop].y);
  });

  it('measures the radii on its own axes when the chin is not straight below the forehead', () => {
    const lm = syntheticLandmarks(face);
    lm[FACE_LANDMARK.foreheadTop] = { x: 500, y: 370 };
    lm[FACE_LANDMARK.chin] = { x: 520, y: 630 };
    lm[FACE_LANDMARK.faceLeft] = { x: 400, y: 500 };
    lm[FACE_LANDMARK.faceRight] = { x: 600, y: 500 };
    const e = estimateHeadEllipse(lm);
    for (const key of ['foreheadTop', 'chin', 'faceLeft', 'faceRight'] as const) {
      expect(ellipseDistance(e, lm[FACE_LANDMARK[key]])).toBeLessThanOrEqual(1.0001);
    }
    // The skull top, about 91 px above the forehead along the face axis.
    expect(ellipseDistance(e, { x: 500, y: 279 })).toBeLessThanOrEqual(1);
  });

  it('leaves the shoulders out', () => {
    const e = estimateHeadEllipse(syntheticLandmarks(face));
    expect(ellipseDistance(e, { x: 500 - 220, y: 500 + 200 })).toBeGreaterThan(1);
  });

  it('rotates with the head', () => {
    const roll = 0.25;
    const lm = syntheticLandmarks({ ...face, rollRadians: roll });
    const e = estimateHeadEllipse(lm);
    expect(e.angle).toBeCloseTo(roll, 9);
    expect(ellipseDistance(e, lm[FACE_LANDMARK.chin])).toBeLessThanOrEqual(1.0001);
  });
});

describe('rollAngle', () => {
  it('is 0 for a level face and follows the roll', () => {
    expect(rollAngle(syntheticLandmarks({ cx: 0, cy: 0, width: 100, height: 120 }))).toBeCloseTo(0, 9);
    expect(rollAngle(syntheticLandmarks({ cx: 0, cy: 0, width: 100, height: 120, rollRadians: -0.4 }))).toBeCloseTo(-0.4, 9);
  });
});
