import { render, screen } from '@testing-library/angular';
import { EmergencyBarComponent, EmergencyCall } from './emergency-bar.component';

const CALLS: EmergencyCall[] = [
  { id: 'emergency', label: 'Llamar al 112', phone: '112', tone: 'danger' },
  { id: 'contact', label: 'Llamar a la matrona', phone: '+34 000 000 000', tone: 'neutral' },
];

describe('EmergencyBarComponent', () => {
  it('renders each call as a link with an accessible name and a tel: href', async () => {
    await render(EmergencyBarComponent, { inputs: { calls: CALLS } });
    expect(screen.getByRole('link', { name: 'Llamar al 112' })).toHaveAttribute('href', 'tel:112');
    expect(screen.getByRole('link', { name: 'Llamar a la matrona' })).toHaveAttribute('href', 'tel:+34000000000');
  });

  it('labels the region and allows overriding the label', async () => {
    await render(EmergencyBarComponent, { inputs: { calls: CALLS, label: 'Urgencias' } });
    expect(screen.getByRole('region', { name: 'Urgencias' })).toBeInTheDocument();
  });

  it('does not render a call whose phone has no digits', async () => {
    await render(EmergencyBarComponent, {
      inputs: { calls: [{ id: 'bad', label: 'Mala', phone: 'abc', tone: 'neutral' }, CALLS[0]] },
    });
    expect(screen.queryByRole('link', { name: 'Mala' })).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('does not render a hostile phone', async () => {
    await render(EmergencyBarComponent, {
      inputs: { calls: [{ id: 'x', label: 'Hostil', phone: 'javascript:alert(1)', tone: 'neutral' }] },
    });
    expect(screen.queryByRole('link', { name: 'Hostil' })).toBeNull();
  });

  it.each(['1+2345', '12', '+1234567890123456', '+', '12-34-56+78'])(
    'does not render the malformed number %s',
    async (phone) => {
      await render(EmergencyBarComponent, {
        inputs: { calls: [{ id: 'x', label: 'Bad', phone, tone: 'neutral' }] },
      });
      expect(screen.queryByRole('link', { name: 'Bad' })).toBeNull();
    },
  );

  it('does not break on a non-string phone coming from storage', async () => {
    const stored = [{ id: 'x', label: 'Stored', phone: 112, tone: 'neutral' }] as unknown as EmergencyCall[];
    await render(EmergencyBarComponent, { inputs: { calls: stored } });
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('projects extra actions', async () => {
    await render(`<ds-emergency-bar [calls]="calls"><button>Extra</button></ds-emergency-bar>`, {
      imports: [EmergencyBarComponent],
      componentProperties: { calls: CALLS },
    });
    expect(screen.getByRole('button', { name: 'Extra' })).toBeInTheDocument();
  });

  it('cleans a spaced number into a dialable tel: href', async () => {
    await render(EmergencyBarComponent, {
      inputs: { calls: [{ id: 'm', label: 'Call', phone: '+34 000 000 000', tone: 'neutral' }] },
    });
    expect(screen.getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:+34000000000');
  });

  it('exposes a test id per call and applies the tone', async () => {
    await render(EmergencyBarComponent, { inputs: { calls: CALLS } });
    expect(screen.getByTestId('ds-emergency-bar')).toBeInTheDocument();
    expect(screen.getByTestId('ds-emergency-bar-call-emergency')).toHaveClass('emergency-bar__call--danger');
    expect(screen.getByTestId('ds-emergency-bar-call-contact')).toHaveClass('emergency-bar__call--neutral');
  });

  it('hides the phone icon so the link name is only its label', async () => {
    const { container } = await render(EmergencyBarComponent, { inputs: { calls: [CALLS[0]] } });
    expect(container.querySelector('lucide-angular')).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders no links for an empty list but keeps the region', async () => {
    await render(EmergencyBarComponent, { inputs: { calls: [] } });
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(screen.getByRole('region')).toBeInTheDocument();
  });

  it('never leaves a non-tel scheme on any link', async () => {
    await render(EmergencyBarComponent, {
      inputs: {
        calls: [
          { id: 'a', label: 'A', phone: 'javascript:alert(1)', tone: 'neutral' },
          { id: 'b', label: 'B', phone: 'data:text/html,<b>1</b>', tone: 'neutral' },
        ],
      },
    });
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });
});
