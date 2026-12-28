import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { ButtonComponent } from '../../atoms/button/button.component';
import { EmergencyBarComponent, EmergencyCall } from './emergency-bar.component';

const ONLY_112: EmergencyCall[] = [{ id: 'emergency', label: 'Llamar al 112', phone: '112', tone: 'danger' }];

const WITH_CONTACT: EmergencyCall[] = [
  ...ONLY_112,
  { id: 'contact', label: 'Llamar a la matrona', phone: '+34 000 000 000', tone: 'neutral' },
];

const meta: Meta<EmergencyBarComponent> = {
  title: 'Organisms/EmergencyBar',
  component: EmergencyBarComponent,
  tags: ['autodocs'],
  decorators: [moduleMetadata({ imports: [ButtonComponent] })],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component: `
Franja de enlaces de llamada de un toque para situaciones urgentes.

Cada llamada es un enlace \`tel:\`. El teléfono se reduce a dígitos y \`+\` antes de usarlo
(puede venir escrito por la usuaria). Tras limpiarlo debe cumplir \`^\\+?\\d{3,15}$\` (un \`+\` opcional
solo al principio y de 3 a 15 dígitos); si no, esa llamada no se muestra.
Objetivos de al menos 56 px y relleno inferior con \`env(safe-area-inset-bottom)\`.
La barra no se posiciona sola: la página decide si es fija o pegajosa.
Se pueden proyectar acciones extra con \`ng-content\`.
        `,
      },
    },
  },
  render: (args) => ({
    props: args,
    template: `<ds-emergency-bar [calls]="calls" [label]="label" />`,
  }),
};

export default meta;
type Story = StoryObj<EmergencyBarComponent>;

export const Only112: Story = { args: { calls: ONLY_112, label: 'Llamadas de emergencia' } };

export const With112AndContact: Story = {
  args: { calls: WITH_CONTACT, label: 'Llamadas de emergencia' },
};

export const WithProjectedAction: Story = {
  render: () => ({
    props: { calls: WITH_CONTACT },
    template: `
      <ds-emergency-bar [calls]="calls">
        <ds-button variant="secondary">Ocultar</ds-button>
      </ds-emergency-bar>
    `,
  }),
};

export const Mobile: Story = {
  render: () => ({
    props: { calls: WITH_CONTACT },
    template: `<div style="max-width: 360px"><ds-emergency-bar [calls]="calls" /></div>`,
  }),
};

export const Dark: Story = {
  render: () => ({
    props: { calls: WITH_CONTACT },
    template: `
      <div class="dark" style="background: var(--color-surface); padding: 16px; display: grid; gap: 16px;">
        <ds-emergency-bar [calls]="calls" />
        <div style="max-width: 360px"><ds-emergency-bar [calls]="calls" /></div>
      </div>
    `,
  }),
  parameters: { backgrounds: { default: 'dark' } },
};
