import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Plus } from 'lucide-angular';
import { ButtonComponent } from 'design-system';
import { StudentOption } from './data-access/student-lookup.service';
import { PaymentsService } from './data-access/payments.service';
import { currentPeriod, lowerFirst, monthlyFeeLabel, parsePeriod, periodLabelFromKey } from './utils/period';
import { PaymentRegistrationFormComponent, PaymentSaveEvent } from './ui/payment-registration-form/payment-registration-form.component';
import { CancelPaymentRequest, PaymentSummaryDashboardComponent, RegisterPaymentRequest } from './ui/payment-summary-dashboard/payment-summary-dashboard.component';
import { StudentPaymentHistoryComponent } from './ui/student-payment-history/student-payment-history.component';

type DashboardMode = 'summary' | 'form' | 'history';

@Component({
  selector: 'app-payments-dashboard',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    ButtonComponent,
    PaymentSummaryDashboardComponent,
    PaymentRegistrationFormComponent,
    StudentPaymentHistoryComponent,
  ],
  templateUrl: './payments-dashboard.html',
  styleUrl: './payments-dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class PaymentsDashboard {
  protected readonly icons = { add: Plus };

  protected readonly paymentsService = inject(PaymentsService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  private readonly title = viewChild<ElementRef<HTMLElement>>('title');
  private readonly form = viewChild(PaymentRegistrationFormComponent);
  private readonly history = viewChild(StudentPaymentHistoryComponent);
  /** data-testid of the control that opened the form or the history, to give focus back on close. */
  private openerTestId: string | null = null;
  /** Mutations already handled: the counter may be above 0 when the page is entered. */
  private seenMutations = this.paymentsService.mutationSuccess();
  private seenCancelFailure = this.paymentsService.cancelFailure();

  protected readonly mode               = signal<DashboardMode>('summary');
  protected readonly selectedStudentId  = signal<string | null>(null);
  protected readonly selectedStudentName = signal('');
  protected readonly prefilledStudent  = signal<StudentOption | null>(null);
  /** Announced politely after a save or a cancel, so the admin knows what was recorded. */
  protected readonly successMessage   = signal('');
  protected readonly historyOffset      = signal(0);

  protected readonly selectedPeriod = signal(currentPeriod());

  protected readonly periodLabel = computed(() => periodLabelFromKey(this.selectedPeriod()));

  /** One polite region: the save/cancel confirmation wins, otherwise the month summary is announced. */
  protected readonly summaryAnnouncement = computed(() => {
    const summary = this.paymentsService.summary();
    if (!summary || this.mode() !== 'summary' || this.paymentsService.summaryLoading()) return '';
    const total = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(summary.total_amount);
    return `Resumen de ${this.periodLabel()}: ${total} cobrados, ${summary.paid.length} pagados, ${summary.pending.length} pendientes, ${summary.overdue.length} vencidos.`;
  });

  constructor() {
    effect(() => {
      this.paymentsService.loadSummary(this.selectedPeriod());
    });

    // Only a new mutation reacts: a counter already above 0 when the page opens, or a month
    // change after a save, must not reload the summary again or move focus.
    effect(() => {
      const failure = this.paymentsService.cancelFailure();
      if (!failure || failure === this.seenCancelFailure) return;
      this.seenCancelFailure = failure;
      untracked(() => this.onCancelFailed(failure.id));
    });

    effect(() => {
      const count = this.paymentsService.mutationSuccess();
      if (count <= this.seenMutations) return;
      this.seenMutations = count;
      untracked(() => this.onMutationSuccess());
    });
  }

  private onCancelFailed(paymentId: string): void {
    // A failed cancellation leaves the row's button disabled-then-enabled: focus must not stay on body.
    this.successMessage.set('');
    this.focusAfterRender(() => {
      const wanted = [`payments-cancel-btn-${paymentId}`, `payments-history-delete-${paymentId}`];
      const hosts = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('ds-button[data-testid]'));
      const host = hosts.find(el => wanted.includes(el.dataset['testid'] ?? ''));
      const button = host?.querySelector('button');
      if (button?.isConnected) button.focus();
      else this.focusTitle();
    });
  }

  private onMutationSuccess(): void {
    this.paymentsService.loadSummary(this.selectedPeriod());
    this.successMessage.set(this.paymentsService.lastMutationMessage());
    const currentMode      = this.mode();
    const currentStudentId = this.selectedStudentId();
    if (currentMode === 'form') {
      this.mode.set('summary');
      this.prefilledStudent.set(null);
    }
    if (currentMode === 'history' && currentStudentId) {
      this.historyOffset.set(0);
      this.paymentsService.loadStudentPayments(currentStudentId);
      this.focusAfterRender(() => this.history()?.focusHeading());
    } else {
      this.focusAfterRender(() => this.focusTitle());
    }
  }

  protected onPeriodChange(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (value && parsePeriod(value)) {
      this.successMessage.set('');
      this.selectedPeriod.set(value);
    }
  }

  protected onShowForm(student: RegisterPaymentRequest | null = null): void {
    this.successMessage.set('');
    this.prefilledStudent.set(student ? { id: student.studentId, name: student.studentName } : null);
    this.openerTestId = student ? `payments-register-btn-${student.studentId}` : 'payments-new-btn';
    this.mode.set('form');
    this.focusAfterRender(() => this.form()?.focusInitial());
  }

  protected onViewHistory(info: { studentId: string; studentName: string }): void {
    this.selectedStudentId.set(info.studentId);
    this.selectedStudentName.set(info.studentName);
    this.historyOffset.set(0);
    this.paymentsService.loadStudentPayments(info.studentId, { limit: 20, offset: 0 });
    this.successMessage.set('');
    this.openerTestId = `payments-history-btn-${info.studentId}`;
    this.mode.set('history');
    this.focusAfterRender(() => this.history()?.focusHeading());
  }

  protected onSave(event: PaymentSaveEvent): void {
    const { type, period_year: year, period_month: month } = event.payload;
    // The month comes from the saved payment: the form lets the admin change it.
    const label = type === 'monthly_fee' && year && month
      ? lowerFirst(monthlyFeeLabel(year, month))
      : 'material';
    this.successMessage.set('');
    this.paymentsService.createPayment(event.payload, `Pago registrado: ${event.studentName}, ${label}.`);
  }

  protected onCancel(): void {
    this.mode.set('summary');
    this.prefilledStudent.set(null);
    this.focusAfterRender(() => this.restoreOpenerFocus());
  }

  protected onCloseHistory(): void {
    this.mode.set('summary');
    this.selectedStudentId.set(null);
    this.selectedStudentName.set('');
    this.focusAfterRender(() => this.restoreOpenerFocus());
  }

  protected onLoadMore(params: { limit: number; offset: number }): void {
    this.historyOffset.set(params.offset);
    this.paymentsService.loadStudentPayments(this.selectedStudentId()!, params, true);
  }

  protected onDeletePayment(id: string): void {
    this.successMessage.set(`Anulando pago de ${this.selectedStudentName()}...`);
    this.paymentsService.deletePayment(id, 'Pago anulado.');
  }

  protected onCancelPayment(request: CancelPaymentRequest): void {
    this.successMessage.set(`Anulando pago de ${request.studentName}...`);
    this.paymentsService.deletePayment(request.paymentId, `Pago anulado: ${request.studentName}.`);
  }

  private focusAfterRender(focus: () => void): void {
    afterNextRender(focus, { injector: this.injector });
  }

  private focusTitle(): void {
    this.title()?.nativeElement.focus();
  }

  /**
   * Back to the control that opened the view, or the heading if it is gone. The control is found
   * by comparing `dataset.testid` while walking the buttons, so the id never goes into a selector.
   */
  private restoreOpenerFocus(): void {
    const testId = this.openerTestId;
    this.openerTestId = null;
    const hosts = this.host.nativeElement.querySelectorAll<HTMLElement>('ds-button[data-testid]');
    const opener = testId ? Array.from(hosts).find(el => el.dataset['testid'] === testId) : undefined;
    const button = opener?.querySelector('button');
    if (button?.isConnected) button.focus();
    else this.focusTitle();
  }
}
