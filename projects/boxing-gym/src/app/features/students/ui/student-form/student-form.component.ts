import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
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
import { isMinor, toIsoDate } from '../../domain/age';

export type StudentFormPayload = StudentCreate;

const PHONE_PATTERN = /^\+?[0-9\s]*$/;
const GUARDIAN_NAME_VALIDATORS: ValidatorFn[] = [Validators.minLength(2), Validators.maxLength(100)];
const GUARDIAN_PHONE_VALIDATORS: ValidatorFn[] = [Validators.maxLength(20), Validators.pattern(PHONE_PATTERN)];
const GUARDIAN_EMAIL_VALIDATORS: ValidatorFn[] = [Validators.email, Validators.maxLength(254)];
const MIN_BIRTH_DATE = '1900-01-01';

/** Rejects birth dates before 1900 or in the future (ISO dates compare lexicographically). */
const birthDateRange: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value: unknown = control.value;
  if (typeof value !== 'string' || value === '') return null;
  return value < MIN_BIRTH_DATE || value > toIsoDate(new Date()) ? { birthDateRange: true } : null;
};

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

  readonly student = input<StudentResponse | null>(null);
  readonly isCreating = computed(() => this.student() === null);

  readonly save = output<StudentFormPayload>();
  readonly cancel = output<void>();

  /** Bounds of the birth date input, mirroring the API (1900-01-01 up to today). */
  readonly minBirthDate = MIN_BIRTH_DATE;
  readonly maxBirthDate = toIsoDate(new Date());

  readonly levels: StudentLevel[] = ['beginner', 'intermediate', 'advanced'];
  readonly levelLabels: Record<StudentLevel, string> = {
    beginner: 'Principiante',
    intermediate: 'Intermedio',
    advanced: 'Avanzado',
  };

  readonly form = this.fb.group({
    full_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    email: ['', [Validators.email, Validators.maxLength(254)]],
    phone: ['', [Validators.maxLength(20), Validators.pattern(PHONE_PATTERN)]],
    birth_date: ['', [Validators.required, birthDateRange]],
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

  /** The student is under 18 today (local date), so the guardian is mandatory. */
  readonly minor = computed(() => isMinor(this.birthDate(), toIsoDate(new Date())));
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

    // Guardian fields are required only while the student is a minor; a hidden block is
    // disabled so a stale value in it can never block the save.
    effect(() => {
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
        control.setValidators(required ? [Validators.required, ...validators] : validators);
        control.updateValueAndValidity({ emitEvent: false });
      }
    });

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

  protected onSubmit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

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
