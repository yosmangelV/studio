import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { PaymentSummaryResponse } from '../../../../core/api/payments.service';
import { PaymentSummaryDashboardComponent } from './payment-summary-dashboard.component';

const summary: PaymentSummaryResponse = {
  period: '2027-01',
  total_amount: 135.5,
  paid: [
    { payment_id: 'pay-1', student_id: 'st-1', student_name: 'Alex Marsh', paid_at: '2027-01-05T10:00:00Z', amount: 45, payment_method: 'bizum' },
    { payment_id: 'pay-2', student_id: 'st-2', student_name: 'Robin Vale', paid_at: '2027-01-07T10:00:00Z', amount: 90.5, payment_method: 'cash' },
  ],
  pending: [{ student_id: 'st-3', student_name: 'Sam Torres' }],
  overdue: [
    { student_id: 'st-4', student_name: 'Kim Rowe' },
    { student_id: 'st-5', student_name: 'Lee Park' },
    { student_id: 'st-6', student_name: 'Jo Hart' },
  ],
  at_risk_of_inactivity: [{ student_id: 'st-4', student_name: 'Kim Rowe', months_unpaid: 3 }],
};

async function setup(inputs: { summary?: PaymentSummaryResponse | null; loading?: boolean; cancellingIds?: Record<string, true> } = { summary }) {
  const cancelPayment = vi.fn();
  const registerPayment = vi.fn();
  const view = await render(PaymentSummaryDashboardComponent, {
    componentInputs: { summary: inputs.summary ?? null, loading: inputs.loading ?? false, cancellingIds: inputs.cancellingIds ?? {} },
    on: { cancelPayment, registerPayment },
  });
  return { ...view, cancelPayment, registerPayment, user: userEvent.setup() };
}

describe('PaymentSummaryDashboardComponent', () => {
  it('shows the total collected and the paid, pending and overdue counts', async () => {
    await setup();

    const totals = screen.getByTestId('payments-summary-totals');
    expect(within(totals).getByTestId('payments-total-amount')).toHaveTextContent(/135,50\s*€/);
    expect(screen.getByTestId('payments-count-paid')).toHaveTextContent('2');
    expect(screen.getByTestId('payments-count-pending')).toHaveTextContent('1');
    expect(screen.getByTestId('payments-count-overdue')).toHaveTextContent('3');
  });

  it('shows each paid student with amount and payment method', async () => {
    await setup();

    const row = screen.getByTestId('payments-paid-item-st-1');
    expect(row).toHaveTextContent('Alex Marsh');
    expect(row).toHaveTextContent(/45,00\s*€/);
    expect(row).toHaveTextContent('Bizum');
    expect(screen.getByTestId('payments-paid-item-st-2')).toHaveTextContent('Efectivo');
  });

  it('shows the real number of unpaid months for students at risk', async () => {
    await setup();
    expect(screen.getByTestId('payments-months-unpaid-st-4')).toHaveTextContent('3 meses sin pagar');
  });

  it('uses the singular for one unpaid month', async () => {
    await setup({ summary: { ...summary, at_risk_of_inactivity: [{ student_id: 'st-4', student_name: 'Kim Rowe', months_unpaid: 1 }] } });
    expect(screen.getByTestId('payments-months-unpaid-st-4')).toHaveTextContent('1 mes sin pagar');
  });

  it('names the student in the cancel button so screen reader users can tell them apart', async () => {
    await setup();
    expect(screen.getByRole('button', { name: /Anular pago de Alex Marsh/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Anular pago de Robin Vale/ })).toBeInTheDocument();
  });

  it('asks for confirmation and emits the cancellation of that payment', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { user, cancelPayment } = await setup();

    await user.click(screen.getByRole('button', { name: /Anular pago de Robin Vale/ }));

    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('Robin Vale'));
    expect(cancelPayment).toHaveBeenCalledWith({ paymentId: 'pay-2', studentName: 'Robin Vale' });
    confirmSpy.mockRestore();
  });

  it('does not cancel the payment when the admin declines the confirmation', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { user, cancelPayment } = await setup();

    await user.click(screen.getByRole('button', { name: /Anular pago de Alex Marsh/ }));

    expect(cancelPayment).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('emits the student when registering a payment from the pending list', async () => {
    const { user, registerPayment } = await setup();
    await user.click(screen.getByRole('button', { name: /Registrar pago de Sam Torres/ }));
    expect(registerPayment).toHaveBeenCalledWith({ studentId: 'st-3', studentName: 'Sam Torres' });
  });

  it('shows an empty message when there is no summary', async () => {
    await setup({ summary: null });
    expect(screen.getByTestId('payments-summary-empty')).toBeInTheDocument();
  });

  it('shows a loading message while the summary loads', async () => {
    await setup({ summary: null, loading: true });
    expect(screen.getByTestId('payments-summary-loading')).toBeInTheDocument();
  });

  it('says so when nobody has paid yet this month', async () => {
    await setup({ summary: { ...summary, paid: [], total_amount: 0 } });
    expect(screen.getByText('Sin pagos este mes.')).toBeInTheDocument();
    expect(screen.getByTestId('payments-count-paid')).toHaveTextContent('0');
  });

  it('disables the cancel button of a payment that is being cancelled and does not emit twice', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { user, cancelPayment } = await setup({ summary, cancellingIds: { 'pay-1': true } });

    const busy = screen.getByRole('button', { name: /Anular pago de Alex Marsh/ });
    expect(busy).toBeDisabled();
    await user.click(busy);
    expect(cancelPayment).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Anular pago de Robin Vale/ })).toBeEnabled();
    confirmSpy.mockRestore();
  });
});
