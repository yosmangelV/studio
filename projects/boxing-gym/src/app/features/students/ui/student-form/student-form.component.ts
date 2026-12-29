import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
  afterNextRender,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ButtonComponent, FormFieldComponent, InputComponent } from 'design-system';
import {
  StudentCreate,
  StudentLevel,
  StudentResponse,
} from '../../../../core/api/students.service';
import { isMinor, todayInSpain } from '../../domain/age';

export type StudentFormPayload = StudentCreate;

/** The API only limits the phone length (20), so punctuation such as "+34 600-000-001" is valid. */
const PHONE_MAX_LENGTH = 20;
const MIN_BIRTH_DATE = '1900-01-01';
/** How often the "today" signal is refreshed, so a form left open past midnight stays correct. */
const TODAY_REFRESH_MS = 60_000;

/** Runs `validator` on the trimmed value, like the API, which strips these fields before validating. */
function onTrimmed(validator: ValidatorFn): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null =>
    validator(new FormControl(typeof control.value === 'string' ? control.value.trim() : control.value));
}

const TRIMMED_REQUIRED = onTrimmed(Validators.required);
const PHONE_VALIDATORS: ValidatorFn[] = [onTrimmed(Validators.maxLength(PHONE_MAX_LENGTH))];
const GUARDIAN_NAME_VALIDATORS: ValidatorFn[] = [
  onTrimmed(Validators.minLength(2)),
  onTrimmed(Validators.maxLength(100)),
];
const GUARDIAN_PHONE_VALIDATORS: ValidatorFn[] = PHONE_VALIDATORS;
const EMAIL_VALIDATORS: ValidatorFn[] = [onTrimmed(Validators.email), onTrimmed(Validators.maxLength(254))];
const GUARDIAN_EMAIL_VALIDATORS = EMAIL_VALIDATORS;

/** Rejects birth dates before 1900 or after `today` (ISO dates compare lexicographically). */
function birthDateRange(today: () => string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value: unknown = control.value;
    if (typeof value !== 'string' || value === '') return null;
    return value < MIN_BIRTH_DATE || value > today() ? { birthDateRange: true } : null;
  };
}

@Component({
  selector: 'app-student-form',
  standalone: true,
  imports: [ReactiveFormsModule, FormFieldComponent, InputComponent, ButtonComponent],
  templateUrl: './student-form.component.html',
  styleUrl: './student-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentFormComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Today in Europe/Madrid; refreshed every minute and on submit so it never goes stale. */
  private readonly today = signal(todayInSpain());

  readonly student = input<StudentResponse | null>(null);
  readonly isCreating = computed(() => this.student() === null);

  readonly save = output<StudentFormPayload>();
  readonly cancel = output<void>();

  /** Bounds of the birth date input, mirroring the API (1900-01-01 up to today). */
  readonly minBirthDate = MIN_BIRTH_DATE;
  readonly maxBirthDate = this.today.asReadonly();

  readonly levels: StudentLevel[] = ['beginner', 'intermediate', 'advanced'];
  readonly levelLabels: Record<StudentLevel, string> = {
    beginner: 'Principiante',
    intermediate: 'Intermedio',
    advanced: 'Avanzado',
  };

  readonly form = this.fb.group({
    full_name: ['', [TRIMMED_REQUIRED, onTrimmed(Validators.minLength(2)), onTrimmed(Validators.maxLength(100))]],
    email: ['', EMAIL_VALIDATORS],
    phone: ['', PHONE_VALIDATORS],
    birth_date: ['', [Validators.required, birthDateRange(() => this.today())]],
    enrollment_date: ['', Validators.required],
    // null = no level chosen yet; reset() also leaves it null, matching the prompt option.
    level: this.fb.control<StudentLevel | null>(null, Validators.required),
    is_active: [true],
    weight: [null as number | null, Validators.min(0.01)],
    guardian_name: ['', GUARDIAN_NAME_VALIDATORS],
    guardian_phone: ['', GUARDIAN_PHONE_VALIDATORS],
    guardian_email: ['', GUARDIAN_EMAIL_VALIDATORS],
    permissions: this.fb.group({
      student: [false],
      instructor: [false],
    }),
  });

  private readonly birthDate = toSignal(this.form.controls.birth_date.valueChanges, {
    initialValue: this.form.controls.birth_date.value,
  });
  private readonly email = toSignal(this.form.controls.email.valueChanges, {
    initialValue: this.form.controls.email.value,
  });

  /** The student is under 18 today (Madrid date), so the guardian is mandatory. */
  readonly minor = computed(() => isMinor(this.birthDate(), this.today()));
  /** An existing record may carry guardian data so the admin can clear it once the student is 18. */
  private readonly hasGuardianData = computed(() => {
    const s = this.student();
    return !!(s?.guardian_name || s?.guardian_phone || s?.guardian_email);
  });
  readonly showGuardian = computed(() => this.minor() || this.hasGuardianData());
  /** Old record of a minor saved before guardians existed: the API rejects any save until completed. */
  readonly missingGuardian = computed(
    () => this.minor() && !this.isCreating() && !this.hasGuardianData(),
  );
  /** Live-region text; set only when the user's own birth date change reveals the guardian block. */
  readonly guardianAnnouncement = signal('');
  private guardianWasShown = false;
  readonly hasEmail = computed(() => (this.email() ?? '').trim().length > 0);

  constructor() {
    const timer = setInterval(() => this.refreshToday(), TODAY_REFRESH_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));

    effect(() => {
      const s = this.student();
      if (s) {
        this.form.patchValue({
          full_name: s.full_name,
          email: s.email ?? '',
          phone: s.phone ?? '',
          birth_date: s.birth_date,
          enrollment_date: s.enrollment_date,
          level: s.level,
          is_active: s.is_active ?? true,
          weight: s.weight ?? null,
          guardian_name: s.guardian_name ?? '',
          guardian_phone: s.guardian_phone ?? '',
          guardian_email: s.guardian_email ?? '',
          permissions: {
            student: s.permissions?.includes('student') ?? false,
            instructor: s.permissions?.includes('instructor') ?? false,
          },
        });
      } else {
        this.form.reset({ is_active: true, permissions: { student: false, instructor: false } });
      }
    });

    // Announce the new fields only after the user edits the birth date, never on the initial load.
    effect(() => {
      const show = this.showGuardian();
      const userRevealed = untracked(() => this.form.controls.birth_date.dirty);
      if (!show) {
        this.guardianAnnouncement.set('');
      } else if (!this.guardianWasShown && userRevealed) {
        this.guardianAnnouncement.set('Se han añadido los campos del tutor al formulario.');
      }
      this.guardianWasShown = show;
    });

    // Guardian rules follow the minor check (a signal): re-applied whenever it changes.
    effect(() => this.applyGuardianRules());

    // System access needs an email: without one the permissions are cleared and disabled.
    effect(() => {
      const permissions = this.form.controls.permissions;
      if (this.hasEmail()) {
        permissions.enable({ emitEvent: false });
      } else {
        permissions.reset({ student: false, instructor: false }, { emitEvent: false });
        permissions.disable({ emitEvent: false });
      }
    });
  }

  /**
   * Guardian fields are required only while the student is a minor; a hidden block is
   * disabled so a stale value in it can never block the save. Reads signals, so it can run
   * inside an effect and also synchronously (see `refreshToday`).
   */
  private applyGuardianRules(): void {
    const required = this.minor();
    const show = this.showGuardian();
    const { guardian_name, guardian_phone, guardian_email } = this.form.controls;
    const guardianFields = [
      { control: guardian_name, validators: GUARDIAN_NAME_VALIDATORS },
      { control: guardian_phone, validators: GUARDIAN_PHONE_VALIDATORS },
      { control: guardian_email, validators: GUARDIAN_EMAIL_VALIDATORS },
    ];
    for (const { control, validators } of guardianFields) {
      if (show) {
        control.enable({ emitEvent: false });
      } else {
        control.reset('', { emitEvent: false });
        control.disable({ emitEvent: false });
      }
      control.setValidators(required ? [TRIMMED_REQUIRED, ...validators] : validators);
      control.updateValueAndValidity({ emitEvent: false });
    }
  }

  /** Recomputes "today" and re-validates the birth date against it. */
  private refreshToday(): void {
    const today = todayInSpain();
    if (today === this.today()) return;
    this.today.set(today);
    this.form.controls.birth_date.updateValueAndValidity({ emitEvent: false });
    this.applyGuardianRules();
  }

  /** Moves focus to the first control that shows an error, once the error state is rendered. */
  private focusFirstInvalid(): void {
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      { injector: this.injector },
    );
  }

  protected onSubmit(): void {
    this.refreshToday();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.focusFirstInvalid();
      return;
    }

    const raw = this.form.getRawValue();
    const creating = this.isCreating();
    // Create omits empty optionals; edit sends null so the admin can clear them.
    const optional = (value: string | null | undefined): string | null | undefined =>
      value?.trim() || (creating ? undefined : null);

    const payload: StudentFormPayload = {
      full_name: raw.full_name!,
      email: optional(raw.email),
      birth_date: raw.birth_date!,
      enrollment_date: raw.enrollment_date!,
      level: raw.level!,
      is_active: raw.is_active ?? true,
      phone: optional(raw.phone),
      weight: raw.weight ?? (creating ? undefined : null),
    };

    if (this.showGuardian()) {
      payload.guardian_name = optional(raw.guardian_name);
      payload.guardian_phone = optional(raw.guardian_phone);
      payload.guardian_email = optional(raw.guardian_email);
    }

    const permissions = this.hasEmail()
      ? Object.entries(raw.permissions)
          .filter(([, checked]) => checked)
          .map(([perm]) => perm)
      : [];
    if (permissions.length > 0) {
      payload.system_access = { permissions };
    }

    this.save.emit(payload);
  }
}
