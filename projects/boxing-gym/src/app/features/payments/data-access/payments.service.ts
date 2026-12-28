import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, Subscription, catchError, finalize, tap } from 'rxjs';
import {
  BoxingGymAPIService,
  GetAnalyticsPaymentsAnalyticsGetParams,
  GetStudentPaymentsStudentsStudentIdPaymentsGetParams,
  ListPaymentsPaymentsGetParams,
  PaymentAnalyticsResponse,
  PaymentCreate,
  PaymentResponse,
  PaymentSummaryResponse,
} from '../../../core/api/payments.service';

type NoNull<T> = { [K in keyof T]: NonNullable<T[K]> };

@Injectable({ providedIn: 'root' })
export class PaymentsService {
  private readonly api = inject(BoxingGymAPIService);

  readonly summary            = signal<PaymentSummaryResponse | null>(null);
  readonly analytics          = signal<PaymentAnalyticsResponse | null>(null);
  readonly paymentsList       = signal<PaymentResponse[]>([]);
  readonly paymentsTotal      = signal(0);
  readonly studentPayments    = signal<PaymentResponse[]>([]);
  readonly studentPaymentsTotal = signal(0);
  readonly loading            = signal(false);
  readonly summaryLoading     = signal(false);
  readonly historyLoading     = signal(false);
  readonly error              = signal<string | null>(null);
  readonly saving             = signal(false);
  readonly mutationSuccess    = signal(0);

  private summaryRequest: Subscription | null = null;
  private summarySeq = 0;

  /**
   * Loads the month summary. The previous summary is cleared up front and any in-flight
   * request is cancelled, so a slow response for another month can never overwrite it.
   */
  loadSummary(period?: string): void {
    this.summaryRequest?.unsubscribe();
    this.summary.set(null);
    this.summaryLoading.set(true);
    this.error.set(null);
    const seq = ++this.summarySeq;
    this.summaryRequest = this.api
      .getSummaryPaymentsSummaryGet(period ? { period } : undefined)
      .pipe(
        tap(data => this.summary.set(data)),
        catchError(() => {
          this.error.set('Error al cargar el resumen de pagos.');
          return EMPTY;
        }),
        finalize(() => {
          if (seq === this.summarySeq) this.summaryLoading.set(false);
        }),
      )
      .subscribe();
  }

  loadAnalytics(params?: GetAnalyticsPaymentsAnalyticsGetParams): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .getAnalyticsPaymentsAnalyticsGet(params as NoNull<GetAnalyticsPaymentsAnalyticsGetParams>)
      .pipe(
        tap(data => this.analytics.set(data)),
        catchError(() => {
          this.error.set('Error al cargar las analíticas.');
          return EMPTY;
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe();
  }

  loadPayments(params?: ListPaymentsPaymentsGetParams): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .listPaymentsPaymentsGet(params as NoNull<ListPaymentsPaymentsGetParams>)
      .pipe(
        tap(res => {
          this.paymentsList.set(res.data ?? []);
          this.paymentsTotal.set(res.total ?? 0);
        }),
        catchError(() => {
          this.error.set('Error al cargar los pagos.');
          return EMPTY;
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe();
  }

  /** Loads a student's history; `append` adds the page to the rows already loaded. */
  loadStudentPayments(
    studentId: string,
    params?: GetStudentPaymentsStudentsStudentIdPaymentsGetParams,
    append = false,
  ): void {
    this.historyLoading.set(true);
    this.error.set(null);
    if (!append) this.studentPayments.set([]);
    this.api
      .getStudentPaymentsStudentsStudentIdPaymentsGet(studentId, params as NoNull<GetStudentPaymentsStudentsStudentIdPaymentsGetParams>)
      .pipe(
        tap(res => {
          const page = res.data ?? [];
          this.studentPayments.update(rows => (append ? [...rows, ...page] : page));
          this.studentPaymentsTotal.set(res.total ?? 0);
        }),
        catchError(() => {
          this.error.set('Error al cargar el historial del alumno.');
          return EMPTY;
        }),
        finalize(() => this.historyLoading.set(false)),
      )
      .subscribe();
  }

  createPayment(payload: PaymentCreate): void {
    this.saving.set(true);
    this.error.set(null);
    this.api
      .createPaymentPaymentsPost(payload)
      .pipe(
        tap(() => this.mutationSuccess.update(n => n + 1)),
        catchError(err => {
          if (err?.status === 409) {
            this.error.set('Ya existe un pago de mensualidad para este alumno en ese mes.');
          } else {
            this.error.set('Error al registrar el pago.');
          }
          return EMPTY;
        }),
        finalize(() => this.saving.set(false)),
      )
      .subscribe();
  }

  deletePayment(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .deletePaymentPaymentsPaymentIdDelete(id)
      .pipe(
        tap(() => this.mutationSuccess.update(n => n + 1)),
        catchError(() => {
          this.error.set('Error al anular el pago.');
          return EMPTY;
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe();
  }
}
