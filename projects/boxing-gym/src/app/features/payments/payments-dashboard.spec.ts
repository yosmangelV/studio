import { signal } from '@angular/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PaymentCreate, PaymentSummaryResponse } from '../../core/api/payments.service';
import { PaymentsService } from './data-access/payments.service';
import { StudentLookupService } from './data-access/student-lookup.service';
import PaymentsDashboard from './payments-dashboard';

const summary: PaymentSummaryResponse = {
  period: '2027-01',
  total_amount: 0,
  paid: [],
  pending: [{ student_id: 'st-3', student_name: 'Sam Torres' }],
  overdue: [],
  at_risk_of_inactivity: [],
};

// 80 active students: the January case, far beyond the old 20 student limit.
const allStudents = Array.from({ length: 80 }, (_, i) => ({
  id: `st-${i + 1}`,
  name: `Student ${String(i + 1).padStart(3, '0')}`,
}));

function makePaymentsService() {
  return {
    summary: signal<PaymentSummaryResponse | null>(summary),
    loading: signal(false),
    summaryLoading: signal(false),
    historyLoading: signal(false),
    error: signal<string | null>(null),
    saving: signal(false),
    mutationSuccess: signal(0),
    studentPayments: signal([]),
    studentPaymentsTotal: signal(0),
    loadSummary: vi.fn(),
    loadStudentPayments: vi.fn(),
    createPayment: vi.fn<(payload: PaymentCreate) => void>(),
    deletePayment: vi.fn(),
  };
}

async function setup() {
  const payments = makePaymentsService();
  const lookup = {
    search: (term: string) => {
      const matches = term
        ? allStudents.filter(s => s.name.toLowerCase().includes(term.toLowerCase()))
        : allStudents.slice(0, 100);
      return of({ options: matches, total: matches.length });
    },
  };
  await render(PaymentsDashboard, {
    providers: [
      provideRouter([]),
      { provide: PaymentsService, useValue: payments },
      { provide: StudentLookupService, useValue: lookup },
    ],
  });
  return { payments, user: userEvent.setup() };
}

async function changeMonth(user: ReturnType<typeof userEvent.setup>, value: string) {
  const input = screen.getByLabelText('Seleccionar mes');
  await user.clear(input);
  await user.type(input, value);
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('PaymentsDashboard', () => {
  it('loads the summary of the month the admin picks', async () => {
    const { payments, user } = await setup();
    await changeMonth(user, '2027-01');

    await waitFor(() => expect(payments.loadSummary).toHaveBeenLastCalledWith('2027-01'));
    expect(screen.getByTestId('payments-period-label')).toHaveTextContent('Enero de 2027');
  });

  it('opens the registration form on the selected month', async () => {
    const { user } = await setup();
    await changeMonth(user, '2027-01');
    await user.click(screen.getByTestId('payments-new-btn'));

    expect(screen.getByTestId('payments-form-period-label')).toHaveTextContent('Mensualidad de enero de 2027');
  });

  it('prefills the student when registering from a pending row', async () => {
    const { user } = await setup();
    await user.click(screen.getByTestId('payments-register-btn-st-3'));

    expect(screen.getByRole('combobox', { name: 'Alumno' })).toHaveValue('Sam Torres');
  });

  it('can find and register a payment for the 60th active student by name', async () => {
    const { payments, user } = await setup();
    await changeMonth(user, '2027-01');
    await user.click(screen.getByTestId('payments-new-btn'));

    await user.type(screen.getByRole('combobox', { name: 'Alumno' }), 'Student 060');
    await user.click(await screen.findByRole('option', { name: 'Student 060' }));
    await user.type(screen.getByLabelText('Importe (€)'), '45');
    await user.selectOptions(screen.getByLabelText('Método de pago'), 'Transferencia');
    await user.click(screen.getByRole('button', { name: 'Guardar pago' }));

    expect(payments.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({ student_id: 'st-60', period_year: 2027, period_month: 1, amount: 45 }),
    );
  });

  it('confirms the saved payment with the student and month, and returns to the summary', async () => {
    const { payments, user } = await setup();
    await changeMonth(user, '2027-01');
    await user.click(screen.getByTestId('payments-register-btn-st-3'));
    await user.type(screen.getByLabelText('Importe (€)'), '45');
    await user.selectOptions(screen.getByLabelText('Método de pago'), 'Efectivo');
    await user.click(screen.getByRole('button', { name: 'Guardar pago' }));

    payments.mutationSuccess.set(1);

    await waitFor(() =>
      expect(screen.getByTestId('payments-success')).toHaveTextContent(
        'Pago registrado: Sam Torres, mensualidad de enero de 2027.',
      ),
    );
    expect(screen.queryByTestId('payments-registration-form')).not.toBeInTheDocument();
    expect(screen.getByTestId('payments-summary')).toBeInTheDocument();
  });

  it('names the month saved in the payment when the admin changes it in the form', async () => {
    const { payments, user } = await setup();
    await user.click(screen.getByTestId('payments-register-btn-st-3'));
    fireEvent.input(screen.getByLabelText('Período'), { target: { value: '2027-02' } });
    await user.type(screen.getByLabelText('Importe (€)'), '45');
    await user.selectOptions(screen.getByLabelText('Método de pago'), 'Efectivo');
    await user.click(screen.getByRole('button', { name: 'Guardar pago' }));
    payments.mutationSuccess.set(1);

    await waitFor(() =>
      expect(screen.getByTestId('payments-success')).toHaveTextContent('mensualidad de febrero de 2027'),
    );
  });

  it('loads once and keeps focus on the month selector when changing month after a save', async () => {
    const { payments, user } = await setup();
    await user.click(screen.getByTestId('payments-register-btn-st-3'));
    await user.type(screen.getByLabelText('Importe (€)'), '45');
    await user.selectOptions(screen.getByLabelText('Método de pago'), 'Efectivo');
    await user.click(screen.getByRole('button', { name: 'Guardar pago' }));
    payments.mutationSuccess.set(1);
    await screen.findByTestId('payments-success');
    payments.loadSummary.mockClear();

    await changeMonth(user, '2027-03');

    await waitFor(() => expect(payments.loadSummary).toHaveBeenCalledWith('2027-03'));
    expect(payments.loadSummary).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Seleccionar mes')).toHaveFocus();
  });

  it('shows the API error when loading fails', async () => {
    const { payments } = await setup();
    payments.error.set('Error al cargar el resumen de pagos.');
    expect(await screen.findByRole('alert')).toHaveTextContent('Error al cargar el resumen de pagos.');
  });
});
