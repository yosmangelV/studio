import { Barbershop, Point } from './types';

export type BarbershopErrorCode =
  | 'invalid-slug'
  | 'empty-name'
  | 'empty-watermark'
  | 'catalog-size'
  | 'duplicate-haircut'
  | 'empty-haircut-name'
  | 'empty-overlay'
  | 'anchor-out-of-range'
  | 'anchors-degenerate';

export interface BarbershopError {
  readonly code: BarbershopErrorCode;
  /** Dotted path to the offending field, e.g. "catalog.3.anchors.leftTemple". */
  readonly path: string;
}

export type BarbershopValidation =
  | { readonly ok: true; readonly value: Barbershop }
  | { readonly ok: false; readonly errors: readonly BarbershopError[] };

export interface BarbershopValidationOptions {
  /** 10 for the pilot; the T-04 test bench uses 2. */
  readonly expectedCatalogSize: number;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Temples closer than this (normalized) cannot anchor a head. */
const MIN_TEMPLE_DISTANCE = 0.05;

const DEFAULT_OPTIONS: BarbershopValidationOptions = { expectedCatalogSize: 10 };

/** Checks a barbershop config. Returns typed errors, never throws. */
export function validateBarbershop(
  shop: Barbershop,
  options: BarbershopValidationOptions = DEFAULT_OPTIONS,
): BarbershopValidation {
  const errors: BarbershopError[] = [];
  const fail = (code: BarbershopErrorCode, path: string): void => {
    errors.push({ code, path });
  };

  if (!SLUG.test(shop.slug)) fail('invalid-slug', 'slug');
  if (shop.name.trim() === '') fail('empty-name', 'name');
  if (shop.watermarkText.trim() === '') fail('empty-watermark', 'watermarkText');
  if (shop.catalog.length !== options.expectedCatalogSize) fail('catalog-size', 'catalog');

  const seen = new Set<string>();
  shop.catalog.forEach((cut, i) => {
    const base = `catalog.${i}`;
    if (seen.has(cut.id)) fail('duplicate-haircut', `${base}.id`);
    seen.add(cut.id);
    if (cut.name.trim() === '') fail('empty-haircut-name', `${base}.name`);
    if (cut.overlaySrc.trim() === '') fail('empty-overlay', `${base}.overlaySrc`);

    const anchors = Object.entries(cut.anchors) as [string, Point][];
    for (const [key, p] of anchors) {
      if (!isNormalized(p)) fail('anchor-out-of-range', `${base}.anchors.${key}`);
    }
    const { leftTemple, rightTemple } = cut.anchors;
    if (Math.hypot(rightTemple.x - leftTemple.x, rightTemple.y - leftTemple.y) < MIN_TEMPLE_DISTANCE) {
      fail('anchors-degenerate', `${base}.anchors`);
    }
  });

  return errors.length === 0 ? { ok: true, value: shop } : { ok: false, errors };
}

function isNormalized(p: Point): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
}
