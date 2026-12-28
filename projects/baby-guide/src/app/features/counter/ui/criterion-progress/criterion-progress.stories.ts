import { moduleMetadata, type Meta, type StoryObj } from '@storybook/angular';
import { CRITERION_PRESETS, CriterionProgressView } from '../../../../core';
import { CriterionProgress } from './criterion-progress';

interface Args {
  view: CriterionProgressView;
  dark: boolean;
}

const meta: Meta = {
  title: 'Baby Guide/CriterionProgress',
  decorators: [moduleMetadata({ imports: [CriterionProgress] })],
  parameters: { layout: 'fullscreen' },
  render: (rawArgs) => {
    const args = rawArgs as unknown as Args;
    return {
      props: { ...args, criterion: CRITERION_PRESETS.DEFAULT },
      template: `<div class="theme-baby-guide ${args.dark ? 'dark' : ''}" style="padding:1.5rem;background:var(--color-surface);max-width:28rem">
      <app-criterion-progress [view]="view" [criterion]="criterion" />
    </div>`,
    };
  },
  args: { dark: false },
};
export default meta;

type Story = StoryObj;

const segments = (met: number, total = 12) =>
  Array.from({ length: total }, (_, i) => i >= total - met);
const BLOCKS = (met: number) => `${met} de 12 bloques de 10 min con 2 o más contracciones`;

const empty: CriterionProgressView = {
  state: 'empty',
  blocksLine: BLOCKS(0),
  hintLine: null,
  segments: segments(0),
};
const building: CriterionProgressView = {
  state: 'building',
  blocksLine: BLOCKS(5),
  hintLine: null,
  segments: segments(5),
};
const windowFull: CriterionProgressView = {
  state: 'window-full',
  blocksLine: BLOCKS(12),
  hintLine: 'La ventana cumple, pero la serie aún no dura 120 min seguidos',
  segments: segments(12),
};
const met: CriterionProgressView = {
  state: 'met',
  blocksLine: 'Criterio cumplido desde 08:15',
  hintLine: null,
  segments: segments(12),
};

export const EmptyLight: Story = { args: { view: empty } };
export const EmptyDark: Story = { args: { view: empty, dark: true } };
export const InProgressLight: Story = { args: { view: building } };
export const InProgressDark: Story = { args: { view: building, dark: true } };
export const WindowFullSeriesNotYetLight: Story = { args: { view: windowFull } };
export const WindowFullSeriesNotYetDark: Story = { args: { view: windowFull, dark: true } };
export const MetLight: Story = { args: { view: met } };
export const MetDark: Story = { args: { view: met, dark: true } };
