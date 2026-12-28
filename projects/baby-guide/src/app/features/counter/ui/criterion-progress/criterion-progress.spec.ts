import { render, screen } from '@testing-library/angular';
import { describe, expect, it } from 'vitest';
import { CRITERION_PRESETS, CriterionProgressView } from '../../../../core';
import { CriterionProgress } from './criterion-progress';

const WINDOW_FULL: CriterionProgressView = {
  state: 'window-full',
  blocksLine: '12 de 12 bloques de 10 min con 2 o más contracciones',
  hintLine: 'La ventana cumple, pero la serie aún no dura 120 min seguidos',
  segments: Array.from({ length: 12 }, () => true),
};

describe('CriterionProgress', () => {
  it('shows the block text, the sustain hint and the pending notice', async () => {
    await render(CriterionProgress, {
      inputs: { view: WINDOW_FULL, criterion: CRITERION_PRESETS.DEFAULT },
    });

    expect(screen.getByTestId('criterion-blocks')).toHaveTextContent('12 de 12 bloques');
    expect(screen.getByTestId('criterion-sustain-hint')).toHaveTextContent('aún no dura 120 min');
    expect(screen.getByTestId('criterion-pending-notice')).toHaveTextContent(
      '2 contracciones en 10 min durante 120 min',
    );
  });

  it('hides the hint when there is none', async () => {
    await render(CriterionProgress, {
      inputs: {
        view: { ...WINDOW_FULL, state: 'empty', hintLine: null },
        criterion: CRITERION_PRESETS.DEFAULT,
      },
    });

    expect(screen.queryByTestId('criterion-sustain-hint')).not.toBeInTheDocument();
  });
});
