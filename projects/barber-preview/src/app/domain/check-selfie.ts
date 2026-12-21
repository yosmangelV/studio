import { FACE_LANDMARK } from './face-landmarks';
import { rollAngle } from './geometry';
import { Point, SelfieCheck } from './types';

export interface SelfieInput {
  /** Landmarks in pixels, one array per detected face. */
  readonly faces: readonly (readonly Point[])[];
  readonly imageWidth: number;
  /** Mean luma (0..255) of the face skin, measured by the caller. */
  readonly faceLuma: number;
}

export interface SelfieThresholds {
  /** Face width over image width. */
  readonly minFaceWidthRatio: number;
  readonly maxRollDegrees: number;
  /** |nose position across the face − 0.5|; 0 is perfectly frontal. */
  readonly maxYawOffset: number;
  readonly minFaceLuma: number;
}

/** Starting values; tune them with real photos in T-04. */
export const DEFAULT_SELFIE_THRESHOLDS: SelfieThresholds = {
  minFaceWidthRatio: 0.25,
  maxRollDegrees: 15,
  maxYawOffset: 0.12,
  minFaceLuma: 60,
};

/** Decides whether a selfie can be used, in order: faces, size, pose, light. */
export function checkSelfie(
  input: SelfieInput,
  thresholds: SelfieThresholds = DEFAULT_SELFIE_THRESHOLDS,
): SelfieCheck {
  if (input.faces.length === 0) return { kind: 'no-face' };
  if (input.faces.length > 1) return { kind: 'many-faces' };

  const face = input.faces[0];
  const left = face[FACE_LANDMARK.faceLeft];
  const right = face[FACE_LANDMARK.faceRight];
  const faceWidth = Math.hypot(right.x - left.x, right.y - left.y);
  if (faceWidth / input.imageWidth < thresholds.minFaceWidthRatio) return { kind: 'too-small' };

  const rollDegrees = Math.abs((rollAngle(face) * 180) / Math.PI);
  if (rollDegrees > thresholds.maxRollDegrees || yawOffset(face) > thresholds.maxYawOffset) {
    return { kind: 'not-frontal' };
  }

  if (input.faceLuma < thresholds.minFaceLuma) return { kind: 'too-dark' };
  return { kind: 'ok' };
}

/** How far the nose sits from the middle of the face, along the face line. */
export function yawOffset(face: readonly Point[]): number {
  const left = face[FACE_LANDMARK.faceLeft];
  const right = face[FACE_LANDMARK.faceRight];
  const nose = face[FACE_LANDMARK.noseTip];
  const dx = right.x - left.x;
  const dy = right.y - left.y;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return Number.POSITIVE_INFINITY;
  const t = ((nose.x - left.x) * dx + (nose.y - left.y) * dy) / lengthSq;
  return Math.abs(t - 0.5);
}
