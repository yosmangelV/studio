import { FACE_LANDMARK } from './face-landmarks';
import { Ellipse, Point, Similarity } from './types';

/**
 * Least-squares similarity (scale, rotation, translation; no reflection) that
 * maps `from[i]` onto `to[i]`. Returns null when it cannot be determined:
 * fewer than 2 pairs, mismatched lengths, or all `from` points coincide.
 */
export function fitSimilarity(from: readonly Point[], to: readonly Point[]): Similarity | null {
  const n = from.length;
  if (n < 2 || n !== to.length) return null;

  const fromMean = mean(from);
  const toMean = mean(to);
  let dot = 0;
  let cross = 0;
  let norm = 0;
  for (let i = 0; i < n; i++) {
    const px = from[i].x - fromMean.x;
    const py = from[i].y - fromMean.y;
    const qx = to[i].x - toMean.x;
    const qy = to[i].y - toMean.y;
    dot += px * qx + py * qy;
    cross += px * qy - py * qx;
    norm += px * px + py * py;
  }
  if (norm < 1e-12) return null;

  const a = dot / norm;
  const b = cross / norm;
  return {
    a,
    b,
    tx: toMean.x - (a * fromMean.x - b * fromMean.y),
    ty: toMean.y - (b * fromMean.x + a * fromMean.y),
  };
}

export function applySimilarity(t: Similarity, p: Point): Point {
  return { x: t.a * p.x - t.b * p.y + t.tx, y: t.b * p.x + t.a * p.y + t.ty };
}

/** Inverse transform, or null when the scale is zero. */
export function invertSimilarity(t: Similarity): Similarity | null {
  const det = t.a * t.a + t.b * t.b;
  if (det < 1e-12) return null;
  const a = t.a / det;
  const b = -t.b / det;
  return { a, b, tx: -(a * t.tx - b * t.ty), ty: -(b * t.tx + a * t.ty) };
}

export interface HeadEllipseOptions {
  /** Half-width as a multiple of half the face width. */
  readonly widthFactor: number;
  /** How far the skull top sits above the forehead landmark, as a share of forehead-to-chin height. */
  readonly skullTopFactor: number;
}

/** Starting values; tune them with real photos in T-04. */
export const DEFAULT_HEAD_ELLIPSE: HeadEllipseOptions = { widthFactor: 1.08, skullTopFactor: 0.35 };

/**
 * Ellipse covering the skull, from forehead-top to chin, rotated with the eye
 * line. Hair inside it is "shaved" to skin; hair outside is background.
 */
export function estimateHeadEllipse(
  landmarks: readonly Point[],
  options: HeadEllipseOptions = DEFAULT_HEAD_ELLIPSE,
): Ellipse {
  const forehead = landmarks[FACE_LANDMARK.foreheadTop];
  const chin = landmarks[FACE_LANDMARK.chin];
  const left = landmarks[FACE_LANDMARK.faceLeft];
  const right = landmarks[FACE_LANDMARK.faceRight];

  const angle = rollAngle(landmarks);
  const faceHeight = Math.hypot(chin.x - forehead.x, chin.y - forehead.y);
  // Ellipse axes: "across" follows the eye line, "down" is perpendicular to it.
  const across = { x: Math.cos(angle), y: Math.sin(angle) };
  const down = { x: -Math.sin(angle), y: Math.cos(angle) };
  const skullTop = {
    x: forehead.x - down.x * faceHeight * options.skullTopFactor,
    y: forehead.y - down.y * faceHeight * options.skullTopFactor,
  };

  // Extents measured on the ellipse's own axes, so a chin that is not straight
  // below the forehead (head turned or asymmetric face) does not skew the radii.
  const onAcross = (p: Point) => p.x * across.x + p.y * across.y;
  const onDown = (p: Point) => p.x * down.x + p.y * down.y;
  const u0 = onAcross(left);
  const u1 = onAcross(right);
  const v0 = onDown(skullTop);
  const v1 = onDown(chin);
  const uc = (u0 + u1) / 2;
  const vc = (v0 + v1) / 2;
  const base: Ellipse = {
    cx: uc * across.x + vc * down.x,
    cy: uc * across.y + vc * down.y,
    rx: (Math.abs(u1 - u0) / 2) * options.widthFactor,
    ry: Math.abs(v1 - v0) / 2,
    angle,
  };

  // Grow both radii just enough to contain every bounding point.
  const worst = Math.max(...[skullTop, chin, left, right].map((p) => ellipseDistance(base, p)));
  const scale = Math.max(1, worst);
  return { ...base, rx: base.rx * scale, ry: base.ry * scale };
}

/** 0 at the centre, 1 on the edge, more than 1 outside. */
export function ellipseDistance(e: Ellipse, p: Point): number {
  const cos = Math.cos(-e.angle);
  const sin = Math.sin(-e.angle);
  const dx = p.x - e.cx;
  const dy = p.y - e.cy;
  const u = (dx * cos - dy * sin) / e.rx;
  const v = (dx * sin + dy * cos) / e.ry;
  return Math.sqrt(u * u + v * v);
}

/** Head roll in radians from the outer eye corners; 0 when level. */
export function rollAngle(landmarks: readonly Point[]): number {
  const l = landmarks[FACE_LANDMARK.eyeOuterLeft];
  const r = landmarks[FACE_LANDMARK.eyeOuterRight];
  return Math.atan2(r.y - l.y, r.x - l.x);
}

function mean(points: readonly Point[]): Point {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}
