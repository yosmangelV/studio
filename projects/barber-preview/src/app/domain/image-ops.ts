import { ellipseDistance, invertSimilarity } from './geometry';
import { binarize, featherMask } from './masks';
import { Ellipse, Mask, Point, Rgb, RgbaImage, Similarity } from './types';

export function cloneImage(image: RgbaImage): RgbaImage {
  return { width: image.width, height: image.height, data: image.data.slice() };
}

/** Rec. 601 mean luma (0..255) of the pixels where the mask is ≥ 0.5; 0 if none. */
export function meanLuma(image: RgbaImage, mask: Mask): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < mask.data.length; i++) {
    if (mask.data[i] < 0.5) continue;
    const o = i * 4;
    sum += 0.299 * image.data[o] + 0.587 * image.data[o + 1] + 0.114 * image.data[o + 2];
    count++;
  }
  return count === 0 ? 0 : sum / count;
}

/**
 * Median skin colour in a disc (usually the forehead), using only pixels that
 * are face skin and not hair. Null when fewer than `minSamples` qualify.
 */
export function sampleSkinTone(
  image: RgbaImage,
  faceSkin: Mask,
  hair: Mask,
  center: Point,
  radius: number,
  minSamples = 20,
): Rgb | null {
  const r: number[] = [];
  const g: number[] = [];
  const b: number[] = [];
  const x0 = Math.max(0, Math.floor(center.x - radius));
  const x1 = Math.min(image.width - 1, Math.ceil(center.x + radius));
  const y0 = Math.max(0, Math.floor(center.y - radius));
  const y1 = Math.min(image.height - 1, Math.ceil(center.y + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (Math.hypot(x - center.x, y - center.y) > radius) continue;
      const i = y * image.width + x;
      if (faceSkin.data[i] < 0.5 || hair.data[i] >= 0.5) continue;
      r.push(image.data[i * 4]);
      g.push(image.data[i * 4 + 1]);
      b.push(image.data[i * 4 + 2]);
    }
  }
  if (r.length < minSamples) return null;
  return { r: median(r), g: median(g), b: median(b) };
}

export interface ShaveOptions {
  /** Soft edge in pixels. Pixels further than this from the hair never change. */
  readonly featherRadius: number;
  /** Darkening at the edge of the head, 0..1, so the shaved skull is not flat. */
  readonly shading: number;
}

export const DEFAULT_SHAVE: ShaveOptions = { featherRadius: 3, shading: 0.12 };

/**
 * "Shaves" the head: hair inside the head ellipse becomes skin tone, hair
 * outside it becomes the nearest background. Returns a new image.
 */
export function shave(
  image: RgbaImage,
  hair: Mask,
  head: Ellipse,
  skin: Rgb,
  options: ShaveOptions = DEFAULT_SHAVE,
): RgbaImage {
  const out = cloneImage(image);
  const hairBin = binarize(hair);
  const weight = featherMask(hair, options.featherRadius);
  const { width, height } = image;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const w = weight.data[i];
      if (w <= 0) continue;

      const d = ellipseDistance(head, { x, y });
      let target: Rgb | null;
      if (d <= 1) {
        const k = 1 - options.shading * d * d;
        target = { r: skin.r * k, g: skin.g * k, b: skin.b * k };
      } else {
        target = nearestBackground(image, hairBin, head, x, y);
      }
      if (target === null) continue;

      const o = i * 4;
      out.data[o] = image.data[o] * (1 - w) + target.r * w;
      out.data[o + 1] = image.data[o + 1] * (1 - w) + target.g * w;
      out.data[o + 2] = image.data[o + 2] * (1 - w) + target.b * w;
    }
  }
  return out;
}

/**
 * Lays `overlay` on `base`, mapping overlay pixels to base pixels with
 * `overlayToBase`. Pixels where `protect` ≥ 0.5 are never written: that is
 * what keeps the client's face untouched. Returns a new image.
 */
export function compositeOverlay(
  base: RgbaImage,
  overlay: RgbaImage,
  overlayToBase: Similarity,
  protect: Mask | null,
): RgbaImage {
  const out = cloneImage(base);
  const inverse = invertSimilarity(overlayToBase);
  if (inverse === null) return out;

  for (let y = 0; y < base.height; y++) {
    for (let x = 0; x < base.width; x++) {
      const i = y * base.width + x;
      if (protect !== null && protect.data[i] >= 0.5) continue;
      const sx = inverse.a * x - inverse.b * y + inverse.tx;
      const sy = inverse.b * x + inverse.a * y + inverse.ty;
      const px = sampleBilinear(overlay, sx, sy);
      if (px === null || px.a <= 0) continue;

      // Source-over with both alphas, so a cut over a transparent selfie pixel stays visible.
      const o = i * 4;
      const baseA = base.data[o + 3] / 255;
      const outA = px.a + baseA * (1 - px.a);
      if (outA <= 0) continue;
      const keep = (baseA * (1 - px.a)) / outA;
      const add = px.a / outA;
      out.data[o] = base.data[o] * keep + px.r * add;
      out.data[o + 1] = base.data[o + 1] * keep + px.g * add;
      out.data[o + 2] = base.data[o + 2] * keep + px.b * add;
      out.data[o + 3] = outA * 255;
    }
  }
  return out;
}

/** Bilinear sample with premultiplied alpha (no dark fringes); a in 0..1. Null outside. */
function sampleBilinear(img: RgbaImage, x: number, y: number): (Rgb & { a: number }) | null {
  if (x < 0 || y < 0 || x > img.width - 1 || y > img.height - 1) return null;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, img.width - 1);
  const y1 = Math.min(y0 + 1, img.height - 1);
  const fx = x - x0;
  const fy = y - y0;
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  const add = (px: number, py: number, w: number): void => {
    const o = (py * img.width + px) * 4;
    const alpha = (img.data[o + 3] / 255) * w;
    r += img.data[o] * alpha;
    g += img.data[o + 1] * alpha;
    b += img.data[o + 2] * alpha;
    a += alpha;
  };
  add(x0, y0, (1 - fx) * (1 - fy));
  add(x1, y0, fx * (1 - fy));
  add(x0, y1, (1 - fx) * fy);
  add(x1, y1, fx * fy);
  if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 };
  return { r: r / a, g: g / a, b: b / a, a };
}

/**
 * First pixel that is neither hair nor head, walking horizontally away from
 * the head centre, then the other way, then upwards. Null if there is none.
 */
function nearestBackground(image: RgbaImage, hairBin: Mask, head: Ellipse, x: number, y: number): Rgb | null {
  const away = x >= head.cx ? 1 : -1;
  const walks: [number, number][] = [[away, 0], [-away, 0], [0, -1]];
  for (const [dx, dy] of walks) {
    let cx = x + dx;
    let cy = y + dy;
    while (cx >= 0 && cx < image.width && cy >= 0 && cy < image.height) {
      const i = cy * image.width + cx;
      if (hairBin.data[i] === 0 && ellipseDistance(head, { x: cx, y: cy }) > 1) {
        return { r: image.data[i * 4], g: image.data[i * 4 + 1], b: image.data[i * 4 + 2] };
      }
      cx += dx;
      cy += dy;
    }
  }
  return null;
}

function median(values: number[]): number {
  values.sort((p, q) => p - q);
  const mid = values.length >> 1;
  return values.length % 2 === 1 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
}
