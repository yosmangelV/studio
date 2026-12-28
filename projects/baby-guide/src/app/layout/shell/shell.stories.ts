import type { Meta, StoryObj } from '@storybook/angular';
import { applicationConfig } from '@storybook/angular';
import { provideRouter } from '@angular/router';
import { Shell } from './shell';

const meta: Meta<Shell> = {
  title: 'Baby Guide/Shell',
  component: Shell,
  decorators: [applicationConfig({ providers: [provideRouter([])] })],
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<Shell>;

const themed = (mode: 'light' | 'dark') => ({
  template: `<div class="theme-baby-guide ${mode === 'dark' ? 'dark' : ''}"><app-shell /></div>`,
});

/** Only the 112 call: no hospital phone and no alarm signs until T-10 and T-09. */
export const Light: Story = { render: () => themed('light') };
export const Dark: Story = { render: () => themed('dark') };
export const Mobile: Story = {
  render: () => themed('light'),
  parameters: { viewport: { defaultViewport: 'mobile1' } },
};
