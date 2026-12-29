import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { BoxingGymAPIService, PaymentSummaryResponse } from '../../../core/api/payments.service';
import { PaymentsService } from './payments.service';

const summary = (period: string): PaymentSummaryResponse => ({
  period,
  total_amount: 50,
  paid: [],
  pending: [],
  overdue: [],
  at_risk_of_inactivity: [],
});

describe('PaymentsService', () => {
  const api = {
    getSummaryPaymentsSummaryGet: vi.fn(),
    getStudentPaymentsStudentsStudentIdPaymentsGet: vi.fn(),
    deletePaymentPaymentsPaymentIdDelete: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({ providers: [{ provide: BoxingGymAPIService, useValue: api }] });
  });

  it('clears the previous summary when the next month fails to load', () => {
    const service = TestBed.inject(PaymentsService);
    api.getSummaryPaymentsSummaryGet.mockReturnValueOnce(of(summary('2026-12')));
    service.loadSummary('2026-12');
    expect(service.summary()?.period).toBe('2026-12');

    api.getSummaryPaymentsSummaryGet.mockReturnValueOnce(throwError(() => new Error('boom')));
    service.loadSummary('2027-01');

    expect(service.summary()).toBeNull();
    expect(service.error()).not.toBeNull();
    expect(service.summaryLoading()).toBe(false);
  });

  it('ignores a stale response when another month was requested meanwhile', () => {
    const service = TestBed.inject(PaymentsService);
    const slow = new Subject<PaymentSummaryResponse>();
    api.getSummaryPaymentsSummaryGet.mockReturnValueOnce(slow);
    service.loadSummary('2026-12');
    api.getSummaryPaymentsSummaryGet.mockReturnValueOnce(of(summary('2027-01')));
    service.loadSummary('2027-01');

    slow.next(summary('2026-12'));

    expect(service.summary()?.period).toBe('2027-01');
  });

  it('accumulates history pages when appending', () => {
    const service = TestBed.inject(PaymentsService);
    const page = (id: string) => ({ data: [{ id }], total: 2, limit: 1, offset: 0 });
    api.getStudentPaymentsStudentsStudentIdPaymentsGet.mockReturnValueOnce(of(page('a')));
    service.loadStudentPayments('s1', { limit: 1, offset: 0 });
    api.getStudentPaymentsStudentsStudentIdPaymentsGet.mockReturnValueOnce(of(page('b')));
    service.loadStudentPayments('s1', { limit: 1, offset: 1 }, true);

    expect(service.studentPayments().map(p => p.id)).toEqual(['a', 'b']);
  });

  it('drops a late "load more" page when the history was reloaded meanwhile', () => {
    const service = TestBed.inject(PaymentsService);
    const page = (id: string) => ({ data: [{ id }], total: 2, limit: 1, offset: 0 });
    api.getStudentPaymentsStudentsStudentIdPaymentsGet.mockReturnValueOnce(of(page('a')));
    service.loadStudentPayments('s1', { limit: 1, offset: 0 });

    const lateMore = new Subject<ReturnType<typeof page>>();
    api.getStudentPaymentsStudentsStudentIdPaymentsGet.mockReturnValueOnce(lateMore);
    service.loadStudentPayments('s1', { limit: 1, offset: 1 }, true);
    api.getStudentPaymentsStudentsStudentIdPaymentsGet.mockReturnValueOnce(of(page('a')));
    service.loadStudentPayments('s1', { limit: 1, offset: 0 });

    lateMore.next(page('b'));

    expect(service.studentPayments().map(p => p.id)).toEqual(['a']);
    expect(service.historyLoading()).toBe(false);
  });

  it('ignores a second cancellation of the same payment while the first is in flight', () => {
    const service = TestBed.inject(PaymentsService);
    const pending = new Subject<void>();
    api.deletePaymentPaymentsPaymentIdDelete.mockReturnValue(pending);

    service.deletePayment('pay-1', 'Pago anulado: A.');
    service.deletePayment('pay-1', 'Pago anulado: A.');

    expect(api.deletePaymentPaymentsPaymentIdDelete).toHaveBeenCalledTimes(1);
    expect(service.cancellingIds()['pay-1']).toBe(true);

    pending.next();
    pending.complete();

    expect(service.cancellingIds()['pay-1']).toBeUndefined();
    expect(service.lastMutationMessage()).toBe('Pago anulado: A.');
    expect(service.mutationSuccess()).toBe(1);
  });

  it('reports the message of the request that finished, not of the last one sent', () => {
    const service = TestBed.inject(PaymentsService);
    const first = new Subject<void>();
    const second = new Subject<void>();
    api.deletePaymentPaymentsPaymentIdDelete.mockReturnValueOnce(first).mockReturnValueOnce(second);

    service.deletePayment('pay-a', 'Pago anulado: A.');
    service.deletePayment('pay-b', 'Pago anulado: B.');
    first.next();

    expect(service.lastMutationMessage()).toBe('Pago anulado: A.');
  });

  it('flags the failed cancellation and frees the row', () => {
    const service = TestBed.inject(PaymentsService);
    api.deletePaymentPaymentsPaymentIdDelete.mockReturnValue(throwError(() => new Error('500')));

    service.deletePayment('pay-1', 'Pago anulado: A.');

    expect(service.cancelFailure()).toEqual({ id: 'pay-1' });
    expect(service.cancellingIds()['pay-1']).toBeUndefined();
    expect(service.error()).toBe('Error al anular el pago.');
    expect(service.mutationSuccess()).toBe(0);
  });
});
