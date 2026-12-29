import { fireEvent, render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { of } from 'rxjs';
import { StudentLookupService, StudentOption } from '../../data-access/student-lookup.service';
import { PaymentRegistrationFormComponent, PaymentSaveEvent } from './payment-registration-form.component';

const students: StudentOption[] = [
  { id: 'id-1', name: 'Alex Marsh' },
  { id: 'id-2', name: 'Robin Vale' },
];

async function setup(inputs: { period?: string; saving?: boolean; prefilledStudent?: StudentOption | null } = {}) {
  const save = vi.fn<(event: PaymentSaveEvent) => void>();
  const cancel = vi.fn();
  const view = await render(PaymentRegistrationFormComponent, {
    providers: [
      {
        provide: StudentLookupService,
        useValue: { search: () => of({ options: students, total: students.length }) },
      },
    ],
    componentInputs: { period: inputs.period ?? '2027-01', saving: inputs.saving ?? false, prefilledStudent: inputs.prefilledStudent ?? null },
    on: { save, cancel },
  });
  return { ...view, save, cancel, user: userEvent.setup() };
}

describe('PaymentRegistrationFormComponent', () => {
  it('defaults the billing period to the selected month, not the current one', async () => {
    await setup({ period: '2027-01' });

    expect(screen.getByLabelText('Período')).toHaveValue('2027-01');
    expect(screen.getByTestId('payments-form-period-label')).toHaveTextContent('Mensualidad de enero de 2027');
  });

  it('follows the selected month when it changes', async () => {
    const { fixture } = await setup({ period: '2027-01' });
    fixture.componentRef.setInput('period', '2027-02');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(screen.getByLabelText('Período')).toHaveValue('2027-02');
    expect(screen.getByTestId('payments-form-period-label')).toHaveTextContent('Mensualidad de febrero de 2027');
  });

  it('returns to the selected month when switching from material back to monthly fee', async () => {
    const { user } = await setup({ period: '2027-01' });

    await user.click(screen.getByRole('radio', { name: 'Material' }));
    expect(screen.queryByLabelText('Período')).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Mensualidad' }));
    expect(screen.getByLabelText('Período')).toHaveValue('2027-01');
    expect(screen.getByTestId('payments-form-period-label')).toHaveTextContent('Mensualidad de enero de 2027');
  });

  it('emits the payment with year and month of the selected period', async () => {
    const { user, save } = await setup({ period: '2027-01' });

    await user.click(screen.getByRole('combobox', { name: 'Alumno' }));
    await user.click(await screen.findByRole('option', { name: 'Robin Vale' }));
    await user.type(screen.getByLabelText('Importe (€)'), '45');
    await user.selectOptions(screen.getByLabelText('Método de pago'), 'Bizum');
    await user.click(screen.getByRole('button', { name: 'Guardar pago' }));

    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0]).toEqual({
      studentName: 'Robin Vale',
      payload: {
        student_id: 'id-2',
        type: 'monthly_fee',
        amount: 45,
        payment_method: 'bizum',
        notes: null,
        period_year: 2027,
        period_month: 1,
      },
    });
  });

  it('shows validation errors and does not emit when required fields are empty', async () => {
    const { user, save } = await setup();
    await user.click(screen.getByRole('button', { name: 'Guardar pago' }));

    expect(save).not.toHaveBeenCalled();
    expect(await screen.findByText('Selecciona un alumno.')).toBeInTheDocument();
    expect(screen.getByText('Selecciona un método de pago.')).toBeInTheDocument();
  });

  it('does not emit again while a save is in progress', async () => {
    const { user, save } = await setup({ saving: true, prefilledStudent: students[0] });

    await user.type(screen.getByLabelText('Importe (€)'), '45');
    await user.selectOptions(screen.getByLabelText('Método de pago'), 'Efectivo');
    await user.click(screen.getByTestId('payments-form-submit'));
    await user.type(screen.getByLabelText('Importe (€)'), '{Enter}');

    expect(save).not.toHaveBeenCalled();
  });

  it('requires a description for material purchases', async () => {
    const { user, save } = await setup({ prefilledStudent: students[0] });
    await user.click(screen.getByRole('radio', { name: 'Material' }));
    await user.type(screen.getByLabelText('Importe (€)'), '12');
    await user.selectOptions(screen.getByLabelText('Método de pago'), 'Efectivo');
    await user.click(screen.getByRole('button', { name: 'Guardar pago' }));

    expect(save).not.toHaveBeenCalled();
    expect(await screen.findByText('Describe el material comprado.')).toBeInTheDocument();
  });

  it('emits cancel when the user cancels', async () => {
    const { user, cancel } = await setup();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('shows no month label and does not save while the period is incomplete', async () => {
    const { user, save } = await setup({ period: '2027-01', prefilledStudent: students[0] });
    fireEvent.input(screen.getByLabelText('Período'), { target: { value: '2027-' } });
    await user.type(screen.getByLabelText('Importe (€)'), '45');
    await user.selectOptions(screen.getByLabelText('Método de pago'), 'Efectivo');
    await user.click(screen.getByRole('button', { name: 'Guardar pago' }));

    expect(screen.queryByTestId('payments-form-period-label')).not.toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });
});
