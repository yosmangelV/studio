import { describe, expect, it } from 'vitest';
import { describeCriterionProgress } from './criterion-progress';
import { CRITERION_PRESETS } from './domain/criterion-presets';
import { evaluateCriterion } from './domain/criterion';
import { at, contractionsAt, MIN, T0 } from './domain/testing/fixtures';

const { DEFAULT, PRETERM } = CRITERION_PRESETS;

describe('describeCriterionProgress', () => {
  it('describes the empty state with DEFAULT', () => {
    const view = describeCriterionProgress({ kind: 'not-met', blocksMet: 0, blocksNeeded: 12 }, DEFAULT, 'UTC');
    expect(view.state).toBe('empty');
    expect(view.blocksLine).toBe('0 de 12 bloques de 10 min con 2 o más contracciones');
    expect(view.hintLine).toBeNull();
    expect(view.segments).toEqual(Array(12).fill(false));
  });

  it('describes the building state, latest blocks on the right', () => {
    const view = describeCriterionProgress({ kind: 'not-met', blocksMet: 3, blocksNeeded: 12 }, DEFAULT, 'UTC');
    expect(view.state).toBe('building');
    expect(view.blocksLine).toBe('3 de 12 bloques de 10 min con 2 o más contracciones');
    expect(view.segments).toEqual([...Array(9).fill(false), true, true, true]);
  });

  it('interpolates the PRETERM values', () => {
    const view = describeCriterionProgress({ kind: 'not-met', blocksMet: 0, blocksNeeded: 6 }, PRETERM, 'UTC');
    expect(view.blocksLine).toBe('0 de 6 bloques de 10 min con 2 o más contracciones');
    expect(view.segments).toHaveLength(6);
  });

  it('describes the met state with the clock time', () => {
    const view = describeCriterionProgress({ kind: 'met', since: Date.UTC(2030, 0, 1, 12, 5) }, DEFAULT, 'UTC');
    expect(view.state).toBe('met');
    expect(view.blocksLine).toBe('Criterio cumplido desde 12:05');
    expect(view.hintLine).toBeNull();
    expect(view.segments).toEqual(Array(12).fill(true));
  });

  it('met with PRETERM has 6 full segments', () => {
    const view = describeCriterionProgress({ kind: 'met', since: T0 }, PRETERM, 'UTC');
    expect(view.segments).toEqual(Array(6).fill(true));
  });

  it('case B: full window but series too short shows the hint (DEFAULT)', () => {
    const offsets = Array.from({ length: 24 }, (_, i) => i * 5 * MIN);
    const status = evaluateCriterion(contractionsAt(T0, offsets), DEFAULT, at(119));
    const view = describeCriterionProgress(status, DEFAULT, 'UTC');
    expect(view.state).toBe('window-full');
    expect(view.hintLine).toBe('La ventana cumple, pero la serie aún no dura 120 min seguidos');
    expect(view.segments.every(Boolean)).toBe(true);
  });

  it('window-full hint uses the PRETERM sustain time', () => {
    const view = describeCriterionProgress({ kind: 'not-met', blocksMet: 6, blocksNeeded: 6 }, PRETERM, 'UTC');
    expect(view.state).toBe('window-full');
    expect(view.hintLine).toContain('60 min');
  });
});
