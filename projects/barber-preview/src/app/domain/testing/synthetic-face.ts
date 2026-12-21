import { FACE_LANDMARK, FACE_LANDMARK_COUNT } from '../face-landmarks';
import { Point } from '../types';

export interface SyntheticFace {
  readonly cx: number;
  readonly cy: number;
  /** faceLeft to faceRight, pixels. */
  readonly width: number;
  /** foreheadTop to chin, pixels. */
  readonly height: number;
  readonly rollRadians?: number;
  /** Nose offset across the face, as a share of width; 0 is frontal. */
  readonly noseShift?: number;
}

/** Face-local positions as (share of width, share of height) from the centre. */
const LOCAL: Readonly<Record<keyof typeof FACE_LANDMARK, readonly [number, number]>> = {
  noseTip: [0, 0.05],
  foreheadTop: [0, -0.5],
  chin: [0, 0.5],
  faceLeft: [-0.5, 0],
  faceRight: [0.5, 0],
  eyeOuterLeft: [-0.35, -0.1],
  eyeOuterRight: [0.35, -0.1],
  browLeft: [-0.2, -0.2],
  browRight: [0.2, -0.2],
  templeLeft: [-0.4, -0.35],
  templeRight: [0.4, -0.35],
};

/** 478 landmarks in pixels; only the indices the domain reads are meaningful. */
export function syntheticLandmarks(face: SyntheticFace): Point[] {
  const roll = face.rollRadians ?? 0;
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  const place = (u: number, v: number): Point => {
    const x = u * face.width;
    const y = v * face.height;
    return { x: face.cx + x * cos - y * sin, y: face.cy + x * sin + y * cos };
  };

  const points: Point[] = Array.from({ length: FACE_LANDMARK_COUNT }, () => ({ x: face.cx, y: face.cy }));
  for (const key of Object.keys(LOCAL) as (keyof typeof FACE_LANDMARK)[]) {
    const [u, v] = LOCAL[key];
    points[FACE_LANDMARK[key]] = key === 'noseTip' ? place(u + (face.noseShift ?? 0), v) : place(u, v);
  }
  return points;
}
