import { moduleMetadata, type Meta, type StoryObj } from '@storybook/angular';
import { TimeToGoCard } from './time-to-go-card';

interface Args {
  since: number;
  dark: boolean;
}

const SINCE = Date.UTC(2030, 0, 1, 8, 15, 0);

const meta: Meta = {
  title: 'Baby Guide/TimeToGoCard',
  decorators: [moduleMetadata({ imports: [TimeToGoCard] })],
  parameters: { layout: 'fullscreen' },
  render: (rawArgs) => {
    const args = rawArgs as unknown as Args;
    return {
      props: args,
      template: `<div class="theme-baby-guide ${args.dark ? 'dark' : ''}" style="min-height:100vh;background:var(--color-surface)">
      <app-time-to-go-card [since]="since" />
    </div>`,
    };
  },
  args: { since: SINCE, dark: false },
};
export default meta;

type Story = StoryObj;

export const Light: Story = {};
export const Dark: Story = { args: { dark: true } };
