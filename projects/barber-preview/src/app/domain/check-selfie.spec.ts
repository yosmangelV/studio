import { describe, expect, it } from 'vitest';
import { checkSelfie, yawOffset } from './check-selfie';
import { syntheticLandmarks, SyntheticFace } from './testing/synthetic-face';

const IMAGE_WIDTH = 1000;
const FRONTAL: SyntheticFace = { cx: 500, cy: 500, width: 400, height: 520 };

function check(faces: SyntheticFace[], faceLuma = 140) {
  return checkSelfie({ faces: faces.map(syntheticLandmarks), imageWidth: IMAGE_WIDTH, faceLuma });
}

describe('checkSelfie', () => {
  it('accepts a frontal, well-lit, close face', () => {
    expect(check([FRONTAL])).toEqual({ kind: 'ok' });
  });

  it('case A: no face', () => {
    expect(check([])).toEqual({ kind: 'no-face' });
  });

  it('case B: two people', () => {
    expect(check([FRONTAL, { ...FRONTAL, cx: 200 }])).toEqual({ kind: 'many-faces' });
  });

  it('case C: turned face (yaw) and tilted face (roll)', () => {
    expect(check([{ ...FRONTAL, noseShift: 0.2 }])).toEqual({ kind: 'not-frontal' });
    expect(check([{ ...FRONTAL, rollRadians: (20 * Math.PI) / 180 }])).toEqual({ kind: 'not-frontal' });
  });

  it('tolerates a slight tilt and turn', () => {
    expect(check([{ ...FRONTAL, noseShift: 0.05, rollRadians: (8 * Math.PI) / 180 }])).toEqual({ kind: 'ok' });
  });

  it('case D: small face in the background', () => {
    expect(check([{ ...FRONTAL, width: 150 }])).toEqual({ kind: 'too-small' });
  });

  it('flags a dark face', () => {
    expect(check([FRONTAL], 30)).toEqual({ kind: 'too-dark' });
  });

  it('reports size before pose and pose before light', () => {
    expect(check([{ ...FRONTAL, width: 150, noseShift: 0.3 }], 10)).toEqual({ kind: 'too-small' });
    expect(check([{ ...FRONTAL, noseShift: 0.3 }], 10)).toEqual({ kind: 'not-frontal' });
  });
});

describe('yawOffset', () => {
  it('does not mistake roll for yaw', () => {
    const tilted = syntheticLandmarks({ ...FRONTAL, rollRadians: 0.3 });
    expect(yawOffset(tilted)).toBeCloseTo(0, 9);
  });
});
