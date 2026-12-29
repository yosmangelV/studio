import { render, screen, waitFor } from '@testing-library/angular';
import { PaymentResponse } from '../../../../core/api/payments.service';
import { StudentPaymentHistoryComponent } from './student-payment-history.component';

const payment = (id: string): PaymentResponse => ({
  id,
  student_id: 'st-1',
  type: 'monthly_fee',
  period_year: 2027,
  period_month: 1,
  amount: 45,
  payment_method: 'cash',
  paid_at: '2027-01-05T10:00:00Z',
  created_by: 'admin',
  notes: null,
  created_at: '2027-01-05T10:00:00Z',
});

async function setupAfterLoadMore(focusMovesTo: 'nowhere' | 'close') {
  const view = await render(StudentPaymentHistoryComponent, {
    componentInputs: { payments: [payment('a')], total: 50, studentName: 'Alex Marsh', currentOffset: 0 },
  });
  const loadMore = screen.getByRole('button', { name: 'Cargar más' });
  loadMore.focus();
  loadMore.click();

  view.fixture.componentRef.setInput('loading', true);
  view.fixture.detectChanges();
  if (focusMovesTo === 'close') screen.getByRole('button', { name: /Cerrar/ }).focus();
  else (document.activeElement as HTMLElement | null)?.blur();

  view.fixture.componentRef.setInput('payments', [payment('a'), payment('b')]);
  view.fixture.componentRef.setInput('loading', false);
  view.fixture.detectChanges();
  await view.fixture.whenStable();
  return view;
}

describe('StudentPaymentHistoryComponent focus after "Cargar más"', () => {
  it('gives focus back to the button when it was lost while loading', async () => {
    await setupAfterLoadMore('nowhere');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cargar más' })).toHaveFocus());
  });

  it('does not steal focus when the user already moved to another control', async () => {
    await setupAfterLoadMore('close');
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(screen.getByRole('button', { name: /Cerrar/ })).toHaveFocus();
  });
});
