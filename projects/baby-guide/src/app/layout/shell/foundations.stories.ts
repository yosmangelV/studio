import type { Meta, StoryObj } from '@storybook/angular';

interface Swatch {
  readonly label: string;
  readonly background: string;
  readonly color: string;
}

const SURFACES: readonly Swatch[] = [
  { label: 'Surface app', background: '--bg-surface-app', color: '--bg-text-primary' },
  { label: 'Surface raised', background: '--bg-surface-raised', color: '--bg-text-secondary' },
  { label: 'Surface overlay', background: '--bg-surface-overlay', color: '--bg-text-muted' },
];

const FILLS: readonly Swatch[] = [
  { label: 'Brand fill (buttons, bars)', background: '--bg-brand', color: '--color-text-on-primary' },
  { label: 'Alert fill (time to go)', background: '--bg-alert', color: '--color-text-on-primary' },
];

const TEXTS: readonly Swatch[] = [
  { label: 'Brand text, links, focus', background: '--bg-surface-app', color: '--bg-brand-text' },
  { label: 'Alert text', background: '--bg-surface-app', color: '--bg-alert-text' },
];

function swatches(group: readonly Swatch[]): string {
  return group
    .map(
      (s) =>
        `<li style="background:var(${s.background});color:var(${s.color});padding:1rem;border:1px solid var(--color-border);border-radius:var(--radius-md,0.5rem)">${s.label}</li>`,
    )
    .join('');
}

function foundations(mode: 'light' | 'dark'): string {
  const dark = mode === 'dark' ? ' dark' : '';
  return `<div class="theme-baby-guide${dark}" style="padding:1.5rem;display:grid;gap:1.5rem">
    <h2 style="margin:0">Colour roles (${mode})</h2>
    <ul style="list-style:none;margin:0;padding:0;display:grid;gap:0.5rem;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr))">${swatches(SURFACES)}${swatches(FILLS)}${swatches(TEXTS)}</ul>
    <p style="margin:0;color:var(--color-text-secondary)">Secondary text on the app surface.</p>
  </div>`;
}

const meta: Meta = {
  title: 'Baby Guide/Foundations',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj;

export const ColourRolesLight: Story = { render: () => ({ template: foundations('light') }) };
export const ColourRolesDark: Story = { render: () => ({ template: foundations('dark') }) };
