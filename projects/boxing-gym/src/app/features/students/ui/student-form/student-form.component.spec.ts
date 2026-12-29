import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { StudentLevel, StudentResponse } from '../../../../core/api/students.service';
import { todayInSpain } from '../../domain/age';
import { StudentFormComponent, StudentFormPayload } from './student-form.component';

const mockStudent: StudentResponse = {
  id: '1',
  full_name: 'Juan Pérez',
  email: 'juan@test.com',
  phone: '+34600000000',
  level: StudentLevel.intermediate,
  is_active: true,
  birth_date: '1990-05-15',
  enrollment_date: '2024-01-15',
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
};

function yearsAgo(years: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  return todayInSpain(d);
}

const MINOR_BIRTH = yearsAgo(12);
const ADULT_BIRTH = yearsAgo(30);

const minorStudent: StudentResponse = {
  ...mockStudent,
  full_name: 'Menor Prueba',
  email: null,
  birth_date: MINOR_BIRTH,
  guardian_name: 'Tutor Prueba',
  guardian_phone: '+34600000001',
  guardian_email: 'tutor@example.com',
};

async function fillBase(birth: string): Promise<void> {
  await userEvent.type(screen.getByTestId('students-fullname-input'), 'Ana López');
  fireEvent.input(screen.getByTestId('students-birthdate-input'), { target: { value: birth } });
  fireEvent.input(screen.getByTestId('students-enrollmentdate-input'), { target: { value: '2024-06-01' } });
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Nivel' }), 'Principiante');
}

async function fillGuardian(): Promise<void> {
  await userEvent.type(screen.getByTestId('students-guardian-name-input'), 'Tutor Prueba');
  await userEvent.type(screen.getByTestId('students-guardian-phone-input'), '+34600000001');
  await userEvent.type(screen.getByTestId('students-guardian-email-input'), 'tutor@example.com');
}

describe('StudentFormComponent', () => {
  it('renders the form', async () => {
    await render(StudentFormComponent, {
      componentInputs: { student: null },
    });
    expect(screen.getByTestId('students-form')).toBeInTheDocument();
  });

  it('renders all main form fields', async () => {
    await render(StudentFormComponent, {
      componentInputs: { student: null },
    });
    expect(screen.getByTestId('students-fullname-input')).toBeInTheDocument();
    expect(screen.getByTestId('students-email-input')).toBeInTheDocument();
    expect(screen.getByTestId('students-phone-input')).toBeInTheDocument();
    expect(screen.getByTestId('students-birthdate-input')).toBeInTheDocument();
    expect(screen.getByTestId('students-enrollmentdate-input')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Nivel' })).toBeInTheDocument();
    expect(screen.getByTestId('students-submit-button')).toBeInTheDocument();
    expect(screen.getByTestId('students-cancel-button')).toBeInTheDocument();
  });

  it('shows the level prompt instead of an empty select on create', async () => {
    await render(StudentFormComponent, {
      componentInputs: { student: null },
    });
    expect(screen.getByRole('combobox', { name: 'Nivel' })).toHaveDisplayValue('Seleccionar nivel');
  });

  it('pre-populates fields when editing a student', async () => {
    await render(StudentFormComponent, {
      componentInputs: { student: mockStudent },
    });
    expect(screen.getByTestId('students-fullname-input')).toHaveValue('Juan Pérez');
    expect(screen.getByTestId('students-email-input')).toHaveValue('juan@test.com');
  });

  it('emits cancel when cancel button is clicked', async () => {
    const cancelSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: null },
      componentOutputs: { cancel: { emit: cancelSpy } as unknown as never },
    });
    await userEvent.click(screen.getByTestId('students-cancel-button'));
    expect(cancelSpy).toHaveBeenCalled();
  });

  it('does not emit save when form is invalid', async () => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: null },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    await userEvent.click(screen.getByTestId('students-submit-button'));
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['before 1900', '1899-12-31'],
    ['in the future', yearsAgo(-1)],
  ])('does not emit save when the birth date is %s', async (_label, birth) => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: null },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    await fillBase(birth);
    // A future date makes the student a minor: complete the guardian so only the date is invalid.
    if (screen.queryByTestId('students-guardian-fieldset')) await fillGuardian();
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));
    expect(saveSpy).not.toHaveBeenCalled();
    fireEvent.blur(screen.getByTestId('students-birthdate-input'));
    expect(screen.getByTestId('students-birthdate-input')).toHaveAttribute('aria-invalid', 'true');
  });

  it('links the invalid birth date to its error message', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    const birth = screen.getByTestId('students-birthdate-input');
    expect(birth).not.toHaveAttribute('aria-invalid');
    fireEvent.input(birth, { target: { value: '1899-12-31' } });
    fireEvent.blur(birth);
    expect(birth).toHaveAttribute('aria-invalid', 'true');
    const error = await screen.findByRole('alert');
    expect(error).toHaveAttribute('id', birth.getAttribute('aria-describedby'));
  });

  it('flags an invalid email on the native input with aria-invalid', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    const email = screen.getByTestId('students-email-input');
    await userEvent.type(email, 'not-an-email');
    await userEvent.tab();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAttribute('aria-describedby', 'email-error');
  });

  it('moves focus to the first invalid control when submitting an invalid form', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    fireEvent.submit(screen.getByTestId('students-form'));
    await waitFor(() => expect(screen.getByTestId('students-fullname-input')).toHaveFocus());
    expect(screen.getByTestId('students-fullname-input')).toHaveAttribute('aria-invalid', 'true');
  });

  it('links the level select to its error only once it shows one', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    const level = screen.getByTestId('students-level-select');
    expect(level).not.toHaveAttribute('aria-invalid');
    expect(level).not.toHaveAttribute('aria-describedby');
    fireEvent.blur(level);
    expect(level).toHaveAttribute('aria-invalid', 'true');
    expect(level).toHaveAttribute('aria-describedby', 'level-error');
  });

  it('rejects a blank full name and ignores a blank email', async () => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: null },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    await fillBase(ADULT_BIRTH);
    const submit = screen.getByRole('button', { name: /guardar/i });
    const name = screen.getByTestId('students-fullname-input');
    await userEvent.clear(name);
    await userEvent.type(name, '   ');
    expect(submit).toBeDisabled();
    await userEvent.type(name, 'Ana');
    await userEvent.type(screen.getByTestId('students-email-input'), '   ');
    expect(submit).toBeEnabled();
    await userEvent.click(submit);
    expect(saveSpy.mock.calls[0][0].email).toBeUndefined();
  });

  it('accepts a phone with hyphens and punctuation, as the API does', async () => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: null },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    await fillBase(ADULT_BIRTH);
    await userEvent.type(screen.getByTestId('students-phone-input'), '+34 600-000-001');
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));
    expect(saveSpy).toHaveBeenCalledWith(expect.objectContaining({ phone: '+34 600-000-001' }));
  });

  it('rejects a phone longer than 20 characters', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    await fillBase(ADULT_BIRTH);
    await userEvent.type(screen.getByTestId('students-phone-input'), '1'.repeat(21));
    expect(screen.getByRole('button', { name: /guardar/i })).toBeDisabled();
  });

  it('bounds the birth date input from 1900 to today', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    const input = screen.getByTestId('students-birthdate-input');
    expect(input).toHaveAttribute('min', '1900-01-01');
    expect(input).toHaveAttribute('max', todayInSpain());
  });

  it('emits save with correct payload on valid submit', async () => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: null },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });

    await userEvent.type(screen.getByTestId('students-fullname-input'), 'Ana López');
    await userEvent.type(screen.getByTestId('students-email-input'), 'ana@test.com');
    fireEvent.input(screen.getByTestId('students-birthdate-input'), { target: { value: '1995-03-20' } });
    fireEvent.input(screen.getByTestId('students-enrollmentdate-input'), { target: { value: '2024-06-01' } });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Nivel' }), 'Principiante');
    // Use getByRole to target the inner <button> element, not the ds-button host
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));

    expect(saveSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        full_name: 'Ana López',
        email: 'ana@test.com',
        level: 'beginner',
      })
    );
  });

  it('shows permissions section on create, never admin', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    expect(screen.getByTestId('perm-student')).toBeInTheDocument();
    expect(screen.getByTestId('perm-instructor')).toBeInTheDocument();
    expect(screen.queryByTestId('perm-admin')).not.toBeInTheDocument();
  });

  it('shows permissions section on edit, never admin', async () => {
    await render(StudentFormComponent, { componentInputs: { student: mockStudent } });
    expect(screen.getByTestId('perm-student')).toBeInTheDocument();
    expect(screen.getByTestId('perm-instructor')).toBeInTheDocument();
    expect(screen.queryByTestId('perm-admin')).not.toBeInTheDocument();
  });

  it('leaves the student access checkbox unchecked on create', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    await userEvent.type(screen.getByTestId('students-email-input'), 'ana@test.com');
    expect(screen.getByTestId('perm-student')).toBeEnabled();
    expect(screen.getByTestId('perm-student')).not.toBeChecked();
  });

  it('disables the access checkboxes and explains why while the email is empty', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    expect(screen.getByTestId('perm-student')).toBeDisabled();
    expect(screen.getByTestId('perm-instructor')).toBeDisabled();
    expect(screen.getByTestId('students-access-hint')).toBeInTheDocument();

    await userEvent.type(screen.getByTestId('students-email-input'), 'ana@test.com');
    expect(screen.getByTestId('perm-student')).toBeEnabled();
    expect(screen.queryByTestId('students-access-hint')).not.toBeInTheDocument();
  });

  it('clears a checked permission when the email is emptied', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    const email = screen.getByTestId('students-email-input');
    await userEvent.type(email, 'ana@test.com');
    await userEvent.click(screen.getByTestId('perm-student'));
    expect(screen.getByTestId('perm-student')).toBeChecked();
    await userEvent.clear(email);
    expect(screen.getByTestId('perm-student')).not.toBeChecked();
    expect(screen.getByTestId('perm-student')).toBeDisabled();
  });

  it('populates student/instructor permissions from existing student on edit', async () => {
    const studentWithPerms: StudentResponse = { ...mockStudent, permissions: ['instructor'] };
    await render(StudentFormComponent, { componentInputs: { student: studentWithPerms } });
    expect(screen.getByTestId('perm-student')).not.toBeChecked();
    expect(screen.getByTestId('perm-instructor')).toBeChecked();
  });

  it('includes system_access with student permission in payload on create', async () => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: null },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });

    await userEvent.type(screen.getByTestId('students-fullname-input'), 'Roberto García');
    await userEvent.type(screen.getByTestId('students-email-input'), 'roberto@gym.com');
    await userEvent.click(screen.getByTestId('perm-student'));
    fireEvent.input(screen.getByTestId('students-birthdate-input'), { target: { value: '1980-01-01' } });
    fireEvent.input(screen.getByTestId('students-enrollmentdate-input'), { target: { value: '2024-01-01' } });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Nivel' }), 'Avanzado');
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));

    const payload: StudentFormPayload = saveSpy.mock.calls[0][0];
    expect(payload.system_access?.permissions).toContain('student');
    expect(payload.system_access?.permissions).not.toContain('admin');
  });
});

describe('StudentFormComponent guardian block', () => {
  it('is hidden for an adult and for an empty birth date', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    expect(screen.queryByTestId('students-guardian-fieldset')).not.toBeInTheDocument();
    fireEvent.input(screen.getByTestId('students-birthdate-input'), { target: { value: ADULT_BIRTH } });
    expect(screen.queryByTestId('students-guardian-fieldset')).not.toBeInTheDocument();
  });

  it('appears and disappears with the birth date, announced politely and without moving focus', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    const birth = screen.getByTestId('students-birthdate-input');
    birth.focus();
    fireEvent.input(birth, { target: { value: MINOR_BIRTH } });

    expect(screen.getByRole('group', { name: 'Tutor' })).toBeInTheDocument();
    expect(screen.getByTestId('students-guardian-announcement')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByTestId('students-guardian-announcement')).toHaveTextContent(/campos del tutor/i);
    expect(birth).toHaveFocus();

    fireEvent.input(birth, { target: { value: ADULT_BIRTH } });
    expect(screen.queryByTestId('students-guardian-fieldset')).not.toBeInTheDocument();
    expect(screen.getByTestId('students-guardian-announcement')).toHaveTextContent('');
  });

  it('makes the three guardian fields really required for a minor', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    fireEvent.input(screen.getByTestId('students-birthdate-input'), { target: { value: MINOR_BIRTH } });
    expect(screen.getByTestId('students-guardian-name-input')).toBeRequired();
    expect(screen.getByTestId('students-guardian-phone-input')).toBeRequired();
    expect(screen.getByTestId('students-guardian-email-input')).toBeRequired();
  });

  it('does not save a minor without guardian, and saves once it is complete', async () => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: null },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    await fillBase(MINOR_BIRTH);
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));
    expect(saveSpy).not.toHaveBeenCalled();

    await userEvent.type(screen.getByTestId('students-guardian-name-input'), 'Tutor Prueba');
    await userEvent.type(screen.getByTestId('students-guardian-phone-input'), '+34600000001');
    await userEvent.type(screen.getByTestId('students-guardian-email-input'), 'tutor@example.com');
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));

    const payload: StudentFormPayload = saveSpy.mock.calls[0][0];
    expect(payload.guardian_name).toBe('Tutor Prueba');
    expect(payload.guardian_phone).toBe('+34600000001');
    expect(payload.guardian_email).toBe('tutor@example.com');
    expect(payload.email).toBeUndefined();
    expect(payload.system_access).toBeUndefined();
  });

  it('rejects guardian values that are blank or too short once trimmed', async () => {
    await render(StudentFormComponent, { componentInputs: { student: null } });
    await fillBase(MINOR_BIRTH);
    await fillGuardian();
    const submit = screen.getByRole('button', { name: /guardar/i });
    expect(submit).toBeEnabled();

    const name = screen.getByTestId('students-guardian-name-input');
    await userEvent.clear(name);
    await userEvent.type(name, '   ');
    expect(submit).toBeDisabled();
    await userEvent.clear(name);
    await userEvent.type(name, ' A');
    expect(submit).toBeDisabled();
    await userEvent.type(name, 'na');
    expect(submit).toBeEnabled();

    const phone = screen.getByTestId('students-guardian-phone-input');
    await userEvent.clear(phone);
    await userEvent.type(phone, '   ');
    expect(submit).toBeDisabled();
  });

  it('accepts a guardian phone with hyphens', async () => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: null },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    await fillBase(MINOR_BIRTH);
    await fillGuardian();
    const phone = screen.getByTestId('students-guardian-phone-input');
    await userEvent.clear(phone);
    await userEvent.type(phone, '+34 600-000-001');
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));
    expect(saveSpy).toHaveBeenCalledWith(expect.objectContaining({ guardian_phone: '+34 600-000-001' }));
  });

  it('keeps the minor check and the date limit on the Madrid day, refreshed while the form is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      // 23:30 UTC on 28 Dec is already 29 Dec in Madrid.
      vi.setSystemTime(new Date('2026-12-28T23:30:00Z'));
      const { fixture } = await render(StudentFormComponent, { componentInputs: { student: null } });
      const birth = screen.getByTestId('students-birthdate-input');
      expect(birth).toHaveAttribute('max', '2026-12-29');

      // Born 18 years ago on the Madrid day: already an adult, so no guardian block.
      fireEvent.input(birth, { target: { value: '2008-12-29' } });
      expect(screen.queryByTestId('students-guardian-fieldset')).not.toBeInTheDocument();

      // The clock moves to the next Madrid day while the form stays open.
      vi.setSystemTime(new Date('2026-12-29T23:30:00Z'));
      await vi.advanceTimersByTimeAsync(60_000);
      fixture.detectChanges();
      expect(birth).toHaveAttribute('max', '2026-12-30');
    } finally {
      vi.useRealTimers();
    }
  });

  it('drops the guardian requirement on the first submit after midnight, without waiting for the timer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
      const saveSpy = vi.fn();
      await render(StudentFormComponent, {
        componentInputs: { student: null },
        componentOutputs: { save: { emit: saveSpy } as unknown as never },
      });
      // Turns 18 on 29 Dec: a minor today (28 Dec), so the guardian is required and missing.
      await fillBase('2008-12-29');
      expect(screen.getByTestId('students-guardian-name-input')).toBeRequired();

      vi.setSystemTime(new Date('2026-12-29T12:00:00Z'));
      fireEvent.submit(screen.getByTestId('students-form'));

      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(saveSpy.mock.calls[0][0].guardian_name).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not require the guardian for an adult and sends none on create', async () => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: null },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    await fillBase(ADULT_BIRTH);
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));

    const payload: StudentFormPayload = saveSpy.mock.calls[0][0];
    expect(payload).not.toHaveProperty('guardian_name');
    expect(payload).not.toHaveProperty('guardian_phone');
    expect(payload).not.toHaveProperty('guardian_email');
  });

  it('drops guardian values typed before the date turned out to be an adult one', async () => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: null },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    await fillBase(MINOR_BIRTH);
    await userEvent.type(screen.getByTestId('students-guardian-name-input'), 'Tutor Prueba');
    fireEvent.input(screen.getByTestId('students-birthdate-input'), { target: { value: ADULT_BIRTH } });
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));

    expect(saveSpy.mock.calls[0][0]).not.toHaveProperty('guardian_name');
  });

  it('shows the stored guardian when editing and requires it while the student is a minor', async () => {
    await render(StudentFormComponent, { componentInputs: { student: minorStudent } });
    expect(screen.getByTestId('students-guardian-name-input')).toHaveValue('Tutor Prueba');
    expect(screen.getByTestId('students-email-input')).toHaveValue('');
    expect(screen.getByTestId('students-guardian-note')).toHaveTextContent(/obligatorios/);
  });

  it('explains that an old minor record needs a guardian before it can be saved', async () => {
    const legacyMinor: StudentResponse = {
      ...minorStudent,
      guardian_name: null,
      guardian_phone: null,
      guardian_email: null,
    };
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: legacyMinor },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    expect(screen.getByTestId('students-guardian-note')).toHaveTextContent(/no tiene tutor registrado/);
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('sends null for every cleared optional field when editing an adult with a guardian', async () => {
    const adultWithGuardian: StudentResponse = {
      ...minorStudent,
      email: 'ana@test.com',
      phone: '+34600000002',
      weight: 70,
      birth_date: ADULT_BIRTH,
    };
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: adultWithGuardian },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    expect(screen.getByTestId('students-guardian-note')).toHaveTextContent(/18 años/);

    for (const testId of [
      'students-guardian-name-input',
      'students-guardian-phone-input',
      'students-guardian-email-input',
      'students-phone-input',
    ]) {
      await userEvent.clear(screen.getByTestId(testId));
    }
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));

    expect(saveSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        guardian_name: null,
        guardian_phone: null,
        guardian_email: null,
        phone: null,
      }),
    );
  });

  it('sends the new email and null guardian when the minor turned 18', async () => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: { ...minorStudent, birth_date: ADULT_BIRTH } },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    await userEvent.type(screen.getByTestId('students-email-input'), 'propio@example.com');
    await userEvent.clear(screen.getByTestId('students-guardian-name-input'));
    await userEvent.clear(screen.getByTestId('students-guardian-phone-input'));
    await userEvent.clear(screen.getByTestId('students-guardian-email-input'));
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));

    expect(saveSpy).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'propio@example.com', guardian_name: null }),
    );
  });

  it('does not mark the guardian fields required once the student is an adult', async () => {
    await render(StudentFormComponent, {
      componentInputs: { student: { ...minorStudent, birth_date: ADULT_BIRTH } },
    });
    expect(screen.getByTestId('students-guardian-name-input')).not.toBeRequired();
    expect(screen.getByTestId('students-guardian-phone-input')).not.toBeRequired();
    expect(screen.getByTestId('students-guardian-email-input')).not.toBeRequired();
  });

  it('keeps the guardian block when editing a minor even if the birth date is changed to an adult one', async () => {
    await render(StudentFormComponent, { componentInputs: { student: minorStudent } });
    fireEvent.input(screen.getByTestId('students-birthdate-input'), { target: { value: ADULT_BIRTH } });
    expect(screen.getByRole('group', { name: 'Tutor' })).toBeInTheDocument();
    expect(screen.getByTestId('students-guardian-note')).toHaveTextContent(/18 años/);
  });

  it('shows the old-minor note for a record without guardian and offers no way to save it empty', async () => {
    const legacy: StudentResponse = { ...minorStudent, guardian_name: null, guardian_phone: null, guardian_email: null };
    await render(StudentFormComponent, { componentInputs: { student: legacy } });
    expect(screen.getByRole('group', { name: 'Tutor' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /guardar/i })).toBeDisabled();
  });

  it('does not send system_access on edit when no permission is checked', async () => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: { ...mockStudent, birth_date: ADULT_BIRTH } },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));
    expect(saveSpy.mock.calls[0][0]).not.toHaveProperty('system_access');
  });

  it('does not send system_access when the email is emptied even after checking Estudiante', async () => {
    const saveSpy = vi.fn();
    await render(StudentFormComponent, {
      componentInputs: { student: null },
      componentOutputs: { save: { emit: saveSpy } as unknown as never },
    });
    await fillBase(ADULT_BIRTH);
    const email = screen.getByTestId('students-email-input');
    await userEvent.type(email, 'ana@test.com');
    await userEvent.click(screen.getByTestId('perm-student'));
    await userEvent.clear(email);
    await userEvent.click(screen.getByRole('button', { name: /guardar/i }));
    expect(saveSpy.mock.calls[0][0]).not.toHaveProperty('system_access');
  });
});
