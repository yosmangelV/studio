import { CurrencyPipe, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { X } from 'lucide-angular';
import { ButtonComponent } from 'design-system';
import { PaymentResponse } from '../../../../core/api/payments.service';
import { PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS } from '../../utils/payment-labels';
import { periodLabel } from '../../utils/period';

const PAGE_SIZE = 20;

interface DisplayPayment extends PaymentResponse {
  periodLabel: string;
  cancelling: boolean;
}

@Component({
  selector: 'app-student-payment-history',
  standalone: true,
  imports: [ButtonComponent, CurrencyPipe, DatePipe],
  templateUrl: './student-payment-history.component.html',
  styleUrl: './student-payment-history.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentPaymentHistoryComponent {
  protected readonly icons = { close: X };

  readonly payments      = input<PaymentResponse[]>([]);
  readonly total         = input(0);
  readonly loading       = input(false);
  readonly studentName   = input('');
  readonly currentOffset = input(0);
  readonly cancellingIds = input<Readonly<Record<string, true>>>({});

  readonly loadMore      = output<{ limit: number; offset: number }>();
  readonly deletePayment = output<string>();
  readonly close         = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  /** Rows loaded when "Cargar más" was pressed, to restore focus once the page arrives. */
  private pendingFocusIndex: number | null = null;

  protected readonly displayPayments = computed<DisplayPayment[]>(() =>
    this.payments().map(p => ({ ...p, periodLabel: this.toPeriodLabel(p), cancelling: !!this.cancellingIds()[p.id] })),
  );

  protected readonly hasMore = computed(
    () => this.currentOffset() + PAGE_SIZE < this.total(),
  );

  protected readonly typeLabels = PAYMENT_TYPE_LABELS;

  protected readonly methodLabels = PAYMENT_METHOD_LABELS;

  constructor() {
    effect(() => {
      const loading = this.loading();
      this.payments();
      untracked(() => {
        if (loading || this.pendingFocusIndex === null) return;
        const index = this.pendingFocusIndex;
        this.pendingFocusIndex = null;
        afterNextRender(() => this.focusAfterLoadMore(index), { injector: this.injector });
      });
    });
  }

  focusHeading(): void {
    this.heading()?.nativeElement.focus();
  }

  /** The button when it is still there, else the first row that just arrived. */
  private focusAfterLoadMore(firstNewIndex: number): void {
    const root = this.host.nativeElement;
    const button = root.querySelector<HTMLElement>('[data-testid="payments-history-load-more"] button');
    // The user may have moved on while the page loaded: only reclaim focus if it was lost.
    const active = document.activeElement;
    if (active && active !== document.body && active !== button) return;
    const row = root.querySelectorAll<HTMLElement>('tbody tr')[firstNewIndex];
    (button ?? row ?? this.heading()?.nativeElement)?.focus();
  }

  private toPeriodLabel(payment: PaymentResponse): string {
    if (payment.type !== 'monthly_fee' || !payment.period_year || !payment.period_month) {
      return 'Sin periodo';
    }
    return periodLabel(payment.period_year, payment.period_month);
  }

  protected onLoadMore(): void {
    this.pendingFocusIndex = this.payments().length;
    this.loadMore.emit({ limit: PAGE_SIZE, offset: this.currentOffset() + PAGE_SIZE });
  }

  protected onDelete(id: string): void {
    if (this.cancellingIds()[id]) return;
    if (!confirm('¿Anular este pago? El alumno volverá a aparecer como sin pagar en ese mes.')) {
      return;
    }
    this.deletePayment.emit(id);
  }
}
