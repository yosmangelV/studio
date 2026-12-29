import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  DestroyRef,
  untracked,
  viewChild,
  ElementRef,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { startWith } from 'rxjs';
import { FormBuilder, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ButtonComponent, FormFieldComponent } from 'design-system';
import {
  PaymentCreate,
  PaymentMethod,
  PaymentType,
} from '../../../../core/api/payments.service';
import { StudentOption } from '../../data-access/student-lookup.service';
import { StudentPickerComponent } from '../student-picker/student-picker.component';
import { PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS } from '../../utils/payment-labels';
import { monthlyFeeLabel as formatMonthlyFee, parsePeriod } from '../../utils/period';

/** A period must be a complete, in range 'YYYY-MM' (browsers without type=month allow free text). */
const validPeriod: ValidatorFn = control =>
  parsePeriod(control.value as string | null) ? null : { period: true };

export interface PaymentSaveEvent {
  payload: PaymentCreate;
  studentName: string;
}

@Component({
  selector: 'app-payment-registration-form',
  standalone: true,
  imports: [ReactiveFormsModule, FormFieldComponent, ButtonComponent, StudentPickerComponent],
  templateUrl: './payment-registration-form.component.html',
  styleUrl: './payment-registration-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentRegistrationFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  /** Billing period selected in the summary ('YYYY-MM'): the default for a monthly fee. */
  readonly period            = input.required<string>();
  readonly prefilledStudent  = input<StudentOption | null>(null);
  readonly saving            = input(false);

  readonly save   = output<PaymentSaveEvent>();
  readonly cancel = output<void>();

  protected readonly paymentTypes: PaymentType[]   = ['monthly_fee', 'material'];
  protected readonly paymentMethods: PaymentMethod[] = ['cash', 'transfer', 'bizum'];

  protected readonly typeLabels = PAYMENT_TYPE_LABELS;

  protected readonly methodLabels = PAYMENT_METHOD_LABELS;

  protected readonly selectedType = signal<PaymentType>('monthly_fee');
  protected readonly isMonthlyFee = computed(() => this.selectedType() === 'monthly_fee');

  readonly form = this.fb.group({
    // null = nothing chosen yet, matching the [ngValue]="null" prompt options.
    student_id:     this.fb.control<string | null>(null, Validators.required),
    type:           ['monthly_fee' as PaymentType, Validators.required],
    period:         ['', validPeriod],
    amount:         [null as number | null, [Validators.required, Validators.min(0.01)]],
    payment_method: this.fb.control<PaymentMethod | null>(null, Validators.required),
    notes:          [''],
  });

  protected readonly formPeriod = toSignal(
    this.form.controls.period.valueChanges.pipe(startWith(this.form.controls.period.value)),
    { requireSync: true },
  );

  private readonly picker = viewChild(StudentPickerComponent);
  private readonly amountInput = viewChild<ElementRef<HTMLInputElement>>('amountInput');

  protected readonly selectedStudent = signal<StudentOption | null>(null);

  /** "Mensualidad de enero de 2027": what will be saved, stated before saving. */
  protected readonly monthlyFeeLabel = computed(() => {
    const period = parsePeriod(this.formPeriod());
    return period ? formatMonthlyFee(period.year, period.month) : '';
  });

  constructor() {
    // The summary month is the default; a month the admin typed by hand is kept until it changes.
    effect(() => {
      const period = this.period();
      untracked(() => {
        if (this.selectedType() === 'monthly_fee') this.form.controls.period.setValue(period);
      });
    });
  }

  /** Moves focus into the form: the amount when the student is already chosen, else the student. */
  focusInitial(): void {
    if (this.prefilledStudent()) this.amountInput()?.nativeElement.focus();
    else this.picker()?.focus();
  }

  protected onStudentSelected(student: StudentOption | null): void {
    this.selectedStudent.set(student);
    this.form.controls.student_id.setValue(student?.id ?? null);
    this.form.controls.student_id.markAsTouched();
  }

  ngOnInit(): void {
    this.form.get('type')!.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(type => {
      const notesControl = this.form.get('notes')!;
      const periodControl = this.form.get('period')!;
      this.selectedType.set(type as PaymentType);

      if (type === 'material') {
        notesControl.setValidators(Validators.required);
        periodControl.clearValidators();
        periodControl.reset();
      } else {
        notesControl.clearValidators();
        notesControl.reset('');
        periodControl.setValidators(validPeriod);
        periodControl.setValue(this.period());
      }
      notesControl.updateValueAndValidity();
      periodControl.updateValueAndValidity();
    });
  }

  protected onSubmit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;

    const raw = this.form.getRawValue();
    const payload: PaymentCreate = {
      student_id:     raw.student_id!,
      type:           raw.type!,
      amount:         raw.amount!,
      payment_method: raw.payment_method!,
      notes:          raw.notes || null,
    };

    if (raw.type === 'monthly_fee' && raw.period) {
      const [year, month] = raw.period.split('-');
      payload.period_year  = Number(year);
      payload.period_month = Number(month);
    }

    this.save.emit({ payload, studentName: this.selectedStudent()?.name ?? '' });
  }
}
