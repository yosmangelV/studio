import { moduleMetadata, type Meta, type StoryObj } from '@storybook/angular';
import { CounterDisplay } from './counter-display';

const SEC = 1000;
const STATS = {
  lastIntervalMs: 270 * SEC,
  meanIntervalMs: 285 * SEC,
  meanDurationMs: 52 * SEC,
  countInWindow: 3,
};
const NO_STATS = {
  lastIntervalMs: null,
  meanIntervalMs: null,
  meanDurationMs: null,
  countInWindow: 0,
};

interface Args {
  inProgress: boolean;
  elapsedMs: number;
  count: number;
  stats: typeof STATS;
  dark: boolean;
}

const meta: Meta = {
  title: 'Baby Guide/CounterDisplay',
  decorators: [moduleMetadata({ imports: [CounterDisplay] })],
  parameters: { layout: 'fullscreen' },
  render: (rawArgs) => {
    const args = rawArgs as unknown as Args;
    return {
      props: { ...args, lastAction: null },
      template: `<div class="theme-baby-guide ${args.dark ? 'dark' : ''}" style="padding:1.5rem;background:var(--color-surface);max-width:28rem">
      <app-counter-display [inProgress]="inProgress" [elapsedMs]="elapsedMs" [count]="count" [lastAction]="lastAction" [stats]="stats" />
    </div>`,
    };
  },
  args: { dark: false },
};
export default meta;

type Story = StoryObj;

const empty = { inProgress: false, elapsedMs: 0, count: 0, stats: NO_STATS };
const running = { inProgress: true, elapsedMs: 38 * SEC, count: 3, stats: STATS };
const pattern = { inProgress: false, elapsedMs: 0, count: 3, stats: STATS };

export const EmptyLight: Story = { args: empty };
export const EmptyDark: Story = { args: { ...empty, dark: true } };
export const InProgressLight: Story = { args: running };
export const InProgressDark: Story = { args: { ...running, dark: true } };
export const WithStatsLight: Story = { args: pattern };
export const WithStatsDark: Story = { args: { ...pattern, dark: true } };
