import { FACE_OVAL } from './face-landmarks';
import { createMask } from './masks';
import { Mask, Point } from './types';

/**
 * Face skin from the landmarks: inside the face oval and not hair. Lets the
 * app use the small hair-only segmenter instead of the 16 MB multiclass one.
 * Eyes and brows count as "skin" here, which only widens what is protected.
 */
export function faceSkinFromLandmarks(landmarks: readonly Point[], hair: Mask): Mask {
  const oval = FACE_OVAL.map((i) => landmarks[i]);
  const out = createMask(hair.width, hair.height);
  for (let y = 0; y < hair.height; y++) {
    const crossings = scanlineCrossings(oval, y + 0.5);
    for (let k = 0; k + 1 < crossings.length; k += 2) {
      const x0 = Math.max(0, Math.ceil(crossings[k] - 0.5));
      const x1 = Math.min(hair.width - 1, Math.floor(crossings[k + 1] - 0.5));
      for (let x = x0; x <= x1; x++) {
        const i = y * hair.width + x;
        if (hair.data[i] < 0.5) out.data[i] = 1;
      }
    }
  }
  return out;
}

/** Sorted x positions where the horizontal line at `y` crosses the polygon edges. */
function scanlineCrossings(polygon: readonly Point[], y: number): number[] {
  const xs: number[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
      xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
    }
  }
  return xs.sort((p, q) => p - q);
}
