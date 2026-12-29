import { CurrencyPipe, DatePipe, I18nPluralPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { CircleCheck, Hourglass, LucideAngularModule, Siren, TriangleAlert } from 'lucide-angular';
import { BadgeComponent, ButtonComponent, PaginationComponent } from 'design-system';
import { AtRiskStudentInfo, PaidStudentInfo, PaymentSummaryResponse, UnpaidStudentInfo } from '../../../../core/api/payments.service';
import { PAYMENT_METHOD_LABELS } from '../../utils/payment-labels';

const PAGE_SIZE = 10;

export interface RegisterPaymentRequest {
  studentId: string;
  studentName: string;
}

export interface CancelPaymentRequest {
  paymentId: string;
  studentName: string;
}

@Component({
  selector: 'app-payment-summary-dashboard',
  standalone: true,
  imports: [BadgeComponent, ButtonComponent, CurrencyPipe, DatePipe, I18nPluralPipe, LucideAngularModule, PaginationComponent],
  templateUrl: './payment-summary-dashboard.component.html',
  styleUrl: './payment-summary-dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentSummaryDashboardComponent {
  protected readonly icons = { paid: CircleCheck, pending: Hourglass, overdue: TriangleAlert, atRisk: Siren };

  readonly summary = input<PaymentSummaryResponse | null>(null);
  readonly loading = input(false);
  /** Payment ids whose cancellation is in flight. */
  readonly cancellingIds = input<Readonly<Record<string, true>>>({});

  readonly registerPayment = output<RegisterPaymentRequest>();
  readonly viewHistory     = output<{ studentId: string; studentName: string }>();
  readonly cancelPayment   = output<CancelPaymentRequest>();

  protected readonly methodLabels = PAYMENT_METHOD_LABELS;

  protected readonly paid    = computed(() => this.summary()?.paid                  ?? []);
  protected readonly pending = computed(() => this.summary()?.pending               ?? []);
  protected readonly overdue = computed(() => this.summary()?.overdue               ?? []);
  protected readonly atRisk  = computed(() => this.summary()?.at_risk_of_inactivity ?? []);

  protected readonly totalAmount = computed(() => this.summary()?.total_amount ?? 0);

  protected readonly paidPage    = signal(1);
  protected readonly pendingPage = signal(1);
  protected readonly overduePage = signal(1);
  protected readonly atRiskPage  = signal(1);

  protected readonly paidPages    = computed(() => Math.ceil(this.paid().length    / PAGE_SIZE));
  protected readonly pendingPages = computed(() => Math.ceil(this.pending().length / PAGE_SIZE));
  protected readonly overduePages = computed(() => Math.ceil(this.overdue().length / PAGE_SIZE));
  protected readonly atRiskPages  = computed(() => Math.ceil(this.atRisk().length  / PAGE_SIZE));

  protected readonly paidSlice    = computed(() => {
    const cancelling = this.cancellingIds();
    return this.paid()
      .slice((this.paidPage() - 1) * PAGE_SIZE, this.paidPage() * PAGE_SIZE)
      .map(student => ({ ...student, cancelling: !!cancelling[student.payment_id] }));
  });
  protected readonly pendingSlice = computed(() => this.pending().slice((this.pendingPage() - 1) * PAGE_SIZE, this.pendingPage() * PAGE_SIZE));
  protected readonly overdueSlice = computed(() => this.overdue().slice((this.overduePage() - 1) * PAGE_SIZE, this.overduePage() * PAGE_SIZE));
  protected readonly atRiskSlice  = computed(() => this.atRisk() .slice((this.atRiskPage()  - 1) * PAGE_SIZE, this.atRiskPage()  * PAGE_SIZE));

  constructor() {
    // A new summary (other month, or a payment just cancelled) can have fewer pages than the current one.
    effect(() => {
      this.summary();
      this.paidPage.set(1);
      this.pendingPage.set(1);
      this.overduePage.set(1);
      this.atRiskPage.set(1);
    });
  }

  protected onRegister(student: UnpaidStudentInfo | AtRiskStudentInfo): void {
    this.registerPayment.emit({ studentId: student.student_id, studentName: student.student_name });
  }

  protected onCancel(payment: PaidStudentInfo): void {
    if (this.cancellingIds()[payment.payment_id]) return;
    if (!confirm(`¿Anular el pago de ${payment.student_name}? Volverá a aparecer como sin pagar en este mes.`)) {
      return;
    }
    this.cancelPayment.emit({ paymentId: payment.payment_id, studentName: payment.student_name });
  }

  protected onViewHistory(student: PaidStudentInfo | UnpaidStudentInfo | AtRiskStudentInfo): void {
    this.viewHistory.emit({ studentId: student.student_id, studentName: student.student_name });
  }
}
