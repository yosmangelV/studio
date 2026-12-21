import { describe, expect, it } from 'vitest';
import { Barbershop, Haircut, HAIRCUT_IDS } from './types';
import { validateBarbershop } from './validate-barbershop';

function haircut(id: Haircut['id'], overrides: Partial<Haircut> = {}): Haircut {
  return {
    id,
    name: id,
    overlaySrc: `/haircuts/${id}.png`,
    anchors: {
      leftTemple: { x: 0.2, y: 0.6 },
      rightTemple: { x: 0.8, y: 0.6 },
      hairlineTop: { x: 0.5, y: 0.3 },
    },
    suits: [],
    avoid: [],
    reviewedByBarber: false,
    ...overrides,
  };
}

function shop(overrides: Partial<Barbershop> = {}): Barbershop {
  return {
    slug: 'barberia-piloto',
    name: 'Barbería Piloto',
    watermarkText: 'Barbería Piloto',
    catalog: HAIRCUT_IDS.map((id) => haircut(id)),
    ...overrides,
  };
}

function codes(result: ReturnType<typeof validateBarbershop>): string[] {
  return result.ok ? [] : result.errors.map((e) => `${e.code}@${e.path}`);
}

describe('validateBarbershop', () => {
  it('accepts a valid pilot config with the 10 haircuts', () => {
    const result = validateBarbershop(shop());
    expect(result.ok).toBe(true);
  });

  it('accepts a 2-haircut catalog when the test bench asks for 2', () => {
    const catalog = [haircut('taper-fade'), haircut('buzz-cut')];
    expect(validateBarbershop(shop({ catalog }), { expectedCatalogSize: 2 }).ok).toBe(true);
  });

  it.each([
    ['Barberia', 'invalid-slug@slug'],
    ['barberia--piloto', 'invalid-slug@slug'],
    ['', 'invalid-slug@slug'],
  ])('rejects slug %j', (slug, expected) => {
    expect(codes(validateBarbershop(shop({ slug })))).toContain(expected);
  });


  it('rejects blank name and watermark', () => {
    expect(codes(validateBarbershop(shop({ name: '  ', watermarkText: '' })))).toEqual([
      'empty-name@name',
      'empty-watermark@watermarkText',
    ]);
  });

  it('rejects a catalog of the wrong size', () => {
    const catalog = HAIRCUT_IDS.slice(0, 9).map((id) => haircut(id));
    expect(codes(validateBarbershop(shop({ catalog })))).toEqual(['catalog-size@catalog']);
  });

  it('rejects duplicated haircut ids with the path of the repeat', () => {
    const catalog = [...HAIRCUT_IDS.slice(0, 9).map((id) => haircut(id)), haircut('mullet')];
    expect(codes(validateBarbershop(shop({ catalog })))).toEqual(['duplicate-haircut@catalog.9.id']);
  });

  it('rejects anchors outside 0..1 or not finite', () => {
    const bad = haircut('mullet', {
      anchors: {
        leftTemple: { x: -0.1, y: 0.6 },
        rightTemple: { x: 0.8, y: Number.NaN },
        hairlineTop: { x: 0.5, y: 0.3 },
      },
    });
    const catalog = HAIRCUT_IDS.map((id) => (id === 'mullet' ? bad : haircut(id)));
    expect(codes(validateBarbershop(shop({ catalog })))).toEqual([
      'anchor-out-of-range@catalog.2.anchors.leftTemple',
      'anchor-out-of-range@catalog.2.anchors.rightTemple',
    ]);
  });

  it('rejects temples too close to anchor a head', () => {
    const bad = haircut('mohawk', {
      anchors: {
        leftTemple: { x: 0.5, y: 0.6 },
        rightTemple: { x: 0.52, y: 0.6 },
        hairlineTop: { x: 0.5, y: 0.3 },
      },
    });
    const catalog = HAIRCUT_IDS.map((id) => (id === 'mohawk' ? bad : haircut(id)));
    expect(codes(validateBarbershop(shop({ catalog })))).toEqual(['anchors-degenerate@catalog.3.anchors']);
  });

  it('rejects blank haircut name and overlay', () => {
    const bad = haircut('classic', { name: ' ', overlaySrc: '' });
    const catalog = HAIRCUT_IDS.map((id) => (id === 'classic' ? bad : haircut(id)));
    expect(codes(validateBarbershop(shop({ catalog })))).toEqual([
      'empty-haircut-name@catalog.4.name',
      'empty-overlay@catalog.4.overlaySrc',
    ]);
  });
});
