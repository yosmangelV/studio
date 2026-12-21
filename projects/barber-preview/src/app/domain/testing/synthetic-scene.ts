import { FACE_LANDMARK } from '../face-landmarks';
import { ellipseDistance, estimateHeadEllipse } from '../geometry';
import { createMask } from '../masks';
import { Ellipse, Mask, Point, Rgb, RgbaImage } from '../types';
import { syntheticLandmarks, SyntheticFace } from './synthetic-face';

export const BACKGROUND: Rgb = { r: 30, g: 60, b: 200 };
export const HAIR: Rgb = { r: 40, g: 30, b: 20 };
export const SKIN: Rgb = { r: 200, g: 160, b: 130 };

export interface Scene {
  readonly image: RgbaImage;
  readonly landmarks: Point[];
  readonly head: Ellipse;
  readonly hairMask: Mask;
  readonly faceSkinMask: Mask;
}

export interface SceneOptions {
  readonly width?: number;
  readonly height?: number;
  readonly face?: SyntheticFace;
  /** Hair on top of the head (inside the ellipse, above the forehead). */
  readonly topHair?: boolean;
  /** Long hair falling beside the head, outside the ellipse (case F). */
  readonly longHair?: boolean;
}

/**
 * A flat cartoon selfie: background, skin with a texture (so bit-exact checks
 * mean something), hair on top and, optionally, long hair beside the head.
 */
export function syntheticScene(options: SceneOptions = {}): Scene {
  const width = options.width ?? 200;
  const height = options.height ?? 240;
  const face = options.face ?? { cx: 100, cy: 130, width: 90, height: 110 };
  const landmarks = syntheticLandmarks(face);
  const head = estimateHeadEllipse(landmarks);
  const foreheadY = landmarks[FACE_LANDMARK.foreheadTop].y;

  const data = new Uint8ClampedArray(width * height * 4);
  const hairMask = createMask(width, height);
  const faceSkinMask = createMask(width, height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const d = ellipseDistance(head, { x, y });
      const isTopHair = (options.topHair ?? true) && d <= 1 && y < foreheadY + 4;
      const isLongHair = (options.longHair ?? false) && d > 1 && d <= 1.25 && y > face.cy - 30 && y < face.cy + 60;
      let colour: Rgb = BACKGROUND;
      if (isTopHair || isLongHair) {
        colour = HAIR;
        hairMask.data[i] = 1;
      } else if (d <= 1) {
        const t = (x * 7 + y * 13) % 11;
        colour = { r: SKIN.r - t, g: SKIN.g - t, b: SKIN.b - t };
        faceSkinMask.data[i] = 1;
      }
      data[i * 4] = colour.r;
      data[i * 4 + 1] = colour.g;
      data[i * 4 + 2] = colour.b;
      data[i * 4 + 3] = 255;
    }
  }

  return { image: { width, height, data }, landmarks, head, hairMask, faceSkinMask };
}

/** Opaque solid overlay, `size`×`size`. */
export function solidOverlay(size: number, colour: Rgb, alpha = 255): RgbaImage {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = colour.r;
    data[i * 4 + 1] = colour.g;
    data[i * 4 + 2] = colour.b;
    data[i * 4 + 3] = alpha;
  }
  return { width: size, height: size, data };
}

export function pixel(image: RgbaImage, x: number, y: number): Rgb {
  const o = (y * image.width + x) * 4;
  return { r: image.data[o], g: image.data[o + 1], b: image.data[o + 2] };
}
