/** Domain types for barber-preview. Pure TypeScript: no Angular, no DOM. */

export const HAIRCUT_IDS = [
  'modern-mullet',
  'taper-fade',
  'mullet',
  'mohawk',
  'classic',
  'mid-fade',
  'high-fade',
  'low-fade',
  'french-crop',
  'buzz-cut',
] as const;

export type HaircutId = (typeof HAIRCUT_IDS)[number];

/** A point in pixels unless the field says it is normalized (0..1). */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where the overlay PNG meets the head, normalized 0..1 over the PNG. */
export interface HaircutAnchors {
  readonly leftTemple: Point;
  readonly rightTemple: Point;
  readonly hairlineTop: Point;
}

export interface Haircut {
  readonly id: HaircutId;
  readonly name: string;
  /** Frontal PNG with transparency. */
  readonly overlaySrc: string;
  readonly anchors: HaircutAnchors;
  /** "Who it suits", dictated by the barber. Never invented. */
  readonly suits: readonly string[];
  readonly avoid: readonly string[];
  readonly reviewedByBarber: boolean;
}

export interface Barbershop {
  /** QR route: /:slug */
  readonly slug: string;
  readonly name: string;
  readonly watermarkText: string;
  readonly catalog: readonly Haircut[];
}

export type SelfieCheck =
  | { readonly kind: 'ok' }
  | { readonly kind: 'no-face' }
  | { readonly kind: 'many-faces' }
  | { readonly kind: 'not-frontal' }
  | { readonly kind: 'too-small' }
  | { readonly kind: 'too-dark' };

/**
 * RGBA pixels, row-major. Structurally compatible with the DOM's ImageData,
 * so the domain can be tested in Node without a canvas.
 */
export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

/** One value per pixel, 0..1, row-major, same size as its image. */
export interface Mask {
  readonly width: number;
  readonly height: number;
  readonly data: Float32Array;
}

export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** Rotated ellipse in pixels; angle in radians. */
export interface Ellipse {
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  readonly angle: number;
}

/** x' = a·x − b·y + tx ; y' = b·x + a·y + ty (scale + rotation + translation). */
export interface Similarity {
  readonly a: number;
  readonly b: number;
  readonly tx: number;
  readonly ty: number;
}
