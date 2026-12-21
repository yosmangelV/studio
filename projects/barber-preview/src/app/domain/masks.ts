import { Mask } from './types';

export function createMask(width: number, height: number, fill = 0): Mask {
  const data = new Float32Array(width * height);
  if (fill !== 0) data.fill(fill);
  return { width, height, data };
}

/** 1 where the value is at or above the threshold, else 0. */
export function binarize(mask: Mask, threshold = 0.5): Mask {
  const out = createMask(mask.width, mask.height);
  for (let i = 0; i < mask.data.length; i++) out.data[i] = mask.data[i] >= threshold ? 1 : 0;
  return out;
}

/** Square (Chebyshev) max filter of the given radius. */
export function dilate(mask: Mask, radius: number): Mask {
  if (radius <= 0) return { ...mask, data: mask.data.slice() };
  return separable(mask, radius, (values) => {
    let max = 0;
    for (const v of values) if (v > max) max = v;
    return max;
  });
}

/**
 * Square box blur of the given radius. A value spreads at most `radius`
 * pixels, which is what keeps feathering inside `dilate(mask, radius)`.
 */
export function boxBlur(mask: Mask, radius: number): Mask {
  if (radius <= 0) return { ...mask, data: mask.data.slice() };
  const { width, height } = mask;
  const horizontal = createMask(width, height);
  for (let y = 0; y < height; y++) blurLine(mask.data, horizontal.data, y * width, 1, width, radius);
  const out = createMask(width, height);
  for (let x = 0; x < width; x++) blurLine(horizontal.data, out.data, x, width, height, radius);
  return out;
}

/** Hair mask with a soft edge of `radius` pixels, for blending. */
export function featherMask(mask: Mask, radius: number): Mask {
  return boxBlur(binarize(mask), radius);
}

/** Mean over a line with edge clamping, via a running sum. */
function blurLine(src: Float32Array, dst: Float32Array, start: number, step: number, length: number, r: number): void {
  const at = (i: number): number => src[start + Math.min(length - 1, Math.max(0, i)) * step];
  const size = 2 * r + 1;
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += at(i);
  for (let i = 0; i < length; i++) {
    dst[start + i * step] = sum / size;
    sum += at(i + r + 1) - at(i - r);
  }
}

function separable(mask: Mask, radius: number, reduce: (values: number[]) => number): Mask {
  const { width, height } = mask;
  const pass = (src: Float32Array, horizontal: boolean): Float32Array => {
    const dst = new Float32Array(src.length);
    const window: number[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        window.length = 0;
        for (let d = -radius; d <= radius; d++) {
          const xx = horizontal ? x + d : x;
          const yy = horizontal ? y : y + d;
          if (xx >= 0 && xx < width && yy >= 0 && yy < height) window.push(src[yy * width + xx]);
        }
        dst[y * width + x] = reduce(window);
      }
    }
    return dst;
  };
  return { width, height, data: pass(pass(mask.data, true), false) };
}
