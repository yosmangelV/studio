import { FACE_LANDMARK } from '../src/app/domain/face-landmarks';
import { estimateHeadEllipse } from '../src/app/domain/geometry';
import { Mask, Point, RgbaImage } from '../src/app/domain/types';
import { context, toCanvas } from './canvas';

/**
 * Tuning view: hair in red, face skin in green, head ellipse and the
 * landmarks the domain reads. What T-04 adjusts thresholds against.
 */
export function debugView(image: RgbaImage, hair: Mask, faceSkin: Mask, landmarks: readonly Point[] | null): HTMLCanvasElement {
  const tinted = new Uint8ClampedArray(image.data);
  for (let i = 0; i < hair.data.length; i++) {
    const o = i * 4;
    const h = hair.data[i];
    const s = faceSkin.data[i];
    tinted[o] = tinted[o] * 0.4 + 255 * h * 0.6;
    tinted[o + 1] = tinted[o + 1] * 0.4 + 255 * s * 0.6;
    tinted[o + 2] = tinted[o + 2] * 0.4;
  }
  const canvas = toCanvas({ width: image.width, height: image.height, data: tinted });
  if (landmarks === null) return canvas;

  const ctx = context(canvas);
  const line = Math.max(2, image.width / 300);
  const head = estimateHeadEllipse(landmarks);
  ctx.strokeStyle = '#ffeb3b';
  ctx.lineWidth = line;
  ctx.beginPath();
  ctx.ellipse(head.cx, head.cy, head.rx, head.ry, head.angle, 0, 2 * Math.PI);
  ctx.stroke();

  ctx.fillStyle = '#00e5ff';
  for (const index of Object.values(FACE_LANDMARK)) {
    const p = landmarks[index];
    ctx.beginPath();
    ctx.arc(p.x, p.y, line * 1.5, 0, 2 * Math.PI);
    ctx.fill();
  }
  return canvas;
}
