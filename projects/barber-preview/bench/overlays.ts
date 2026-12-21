import { HaircutAnchors, RgbaImage } from '../src/app/domain/types';
import { context, readPixels } from './canvas';

/**
 * Placeholder haircut PNGs drawn in code, only to test the fit and the shave.
 * They are not the real designs (still to be commissioned, see SPEC.md).
 */
export type PlaceholderCut = 'taper-fade' | 'buzz-cut';

const SIZE = 400;
const TEMPLE_Y = 300;
const LEFT_X = 60;
const RIGHT_X = 340;
/** Front hairline peak; a quadratic through the temples with this control point peaks at y = 235. */
const HAIRLINE_CONTROL_Y = 170;

/** Anchors are normalized by `SIZE - 1`, the same scale `overlayAnchorPixels` uses to map them back to pixels. */
const LAST = SIZE - 1;

export const PLACEHOLDER_ANCHORS: HaircutAnchors = {
  leftTemple: { x: LEFT_X / LAST, y: TEMPLE_Y / LAST },
  rightTemple: { x: RIGHT_X / LAST, y: TEMPLE_Y / LAST },
  hairlineTop: { x: (SIZE / 2) / LAST, y: 235 / LAST },
};

export function placeholderOverlay(cut: PlaceholderCut): RgbaImage {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = context(canvas);

  const topY = cut === 'taper-fade' ? 60 : 85; // the taper keeps volume on top
  const opacity = cut === 'taper-fade' ? 0.95 : 0.55; // a buzz cut lets the scalp show

  ctx.save();
  capPath(ctx, topY);
  ctx.clip();
  ctx.fillStyle = `rgba(35, 28, 22, ${opacity})`;
  ctx.fillRect(0, 0, SIZE, SIZE);
  texture(ctx, cut === 'taper-fade' ? 0.35 : 0.25);
  ctx.restore();

  sides(ctx, cut === 'taper-fade' ? 0.85 : 0.5);
  return readPixels(canvas);
}

/** Skull cap above a curved front hairline. */
function capPath(ctx: CanvasRenderingContext2D, topY: number): void {
  const cx = SIZE / 2;
  const rx = (RIGHT_X - LEFT_X) / 2 + 25;
  const ry = TEMPLE_Y - topY;
  ctx.beginPath();
  ctx.moveTo(LEFT_X - 25, TEMPLE_Y);
  ctx.ellipse(cx, TEMPLE_Y, rx, ry, 0, Math.PI, 2 * Math.PI);
  ctx.lineTo(RIGHT_X, TEMPLE_Y);
  ctx.quadraticCurveTo(cx, HAIRLINE_CONTROL_Y, LEFT_X, TEMPLE_Y);
  ctx.closePath();
}

/** Short hair beside the temples, fading out downwards. */
function sides(ctx: CanvasRenderingContext2D, alpha: number): void {
  const fade = ctx.createLinearGradient(0, TEMPLE_Y, 0, TEMPLE_Y + 70);
  fade.addColorStop(0, `rgba(35, 28, 22, ${alpha})`);
  fade.addColorStop(1, 'rgba(35, 28, 22, 0)');
  ctx.fillStyle = fade;
  ctx.fillRect(LEFT_X - 25, TEMPLE_Y, 35, 70);
  ctx.fillRect(RIGHT_X - 10, TEMPLE_Y, 35, 70);
}

/** Deterministic speckle so the cap does not look like flat paint. */
function texture(ctx: CanvasRenderingContext2D, alpha: number): void {
  let seed = 42;
  const next = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 6000; i++) {
    const shade = next() < 0.5 ? 10 : 70;
    ctx.fillStyle = `rgba(${shade}, ${shade * 0.8}, ${shade * 0.6}, ${alpha})`;
    ctx.fillRect(next() * SIZE, next() * SIZE, 1.5, 3);
  }
}
