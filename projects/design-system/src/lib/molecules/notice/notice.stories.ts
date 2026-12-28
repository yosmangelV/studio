import type { Meta, StoryObj } from '@storybook/angular';
import { NoticeComponent } from './notice.component';

const meta: Meta<NoticeComponent> = {
  title: 'Molecules/Notice',
  component: NoticeComponent,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component: `
Mensaje corto y persistente dentro del flujo de la página.

**Tonos:** \`info\` para contexto, \`warning\` para un límite o riesgo que no debe pasar desapercibido.
El texto usa siempre el color de texto principal; el tono se ve en el borde y el icono.
El cuerpo se proyecta con \`ng-content\`; \`heading\` es opcional.
        `,
      },
    },
  },
  argTypes: {
    tone: { control: 'select', options: ['info', 'warning'] },
    heading: { control: 'text' },
  },
  render: (args) => ({
    props: args,
    template: `<ds-notice [tone]="tone" [heading]="heading">Esta herramienta es un apoyo. La decisión la toman ustedes con su matrona.</ds-notice>`,
  }),
};

export default meta;
type Story = StoryObj<NoticeComponent>;

export const Info: Story = { args: { tone: 'info' } };

export const Warning: Story = { args: { tone: 'warning' } };

export const WithHeading: Story = {
  args: { tone: 'warning', heading: 'Pendiente de confirmar' },
};

const ALL = `
  <div style="display: grid; gap: 12px; max-width: 480px;">
    <ds-notice tone="info">Información de contexto.</ds-notice>
    <ds-notice tone="info" heading="Con título">Información con encabezado.</ds-notice>
    <ds-notice tone="warning">Un límite que no debe pasar desapercibido.</ds-notice>
    <ds-notice tone="warning" heading="Con título">Aviso con encabezado.</ds-notice>
  </div>
`;

export const AllVariants: Story = {
  render: () => ({ template: ALL }),
};

export const AllVariantsDark: Story = {
  render: () => ({
    template: `<div class="dark" style="background: var(--color-surface); padding: 16px;">${ALL}</div>`,
  }),
  parameters: { backgrounds: { default: 'dark' } },
};
