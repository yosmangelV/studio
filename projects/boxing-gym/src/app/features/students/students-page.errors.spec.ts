import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { fireEvent, render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { throwError } from 'rxjs';
import { BoxingGymAPIService } from '../../core/api/students.service';
import { AuthService } from '../../core/auth/auth.service';
import { STUDENT_ERROR_MESSAGES } from './data-access/student-errors';
import StudentsPage from './students-page';

function setup(error: HttpErrorResponse) {
  const api = {
    listStudentsStudentsGet: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500 }))),
    createStudentStudentsPost: vi.fn(() => throwError(() => error)),
  };
  return render(StudentsPage, {
    providers: [
      { provide: BoxingGymAPIService, useValue: api },
      { provide: AuthService, useValue: { isAdmin: signal(true) } },
    ],
  });
}

async function submitNewAdult(): Promise<void> {
  await userEvent.click(screen.getByTestId('students-create-button'));
  await userEvent.type(screen.getByTestId('students-fullname-input'), 'Ana López');
  fireEvent.input(screen.getByTestId('students-birthdate-input'), { target: { value: '1990-01-01' } });
  fireEvent.input(screen.getByTestId('students-enrollmentdate-input'), { target: { value: '2024-06-01' } });
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Nivel' }), 'Principiante');
  await userEvent.click(screen.getByRole('button', { name: /guardar/i }));
}

describe('StudentsPage API errors', () => {
  it.each(Object.entries(STUDENT_ERROR_MESSAGES))(
    'announces the message for the API detail "%s"',
    async (detail, message) => {
      await setup(new HttpErrorResponse({ status: 409, error: { detail } }));
      await submitNewAdult();
      expect(await screen.findByText(message)).toHaveAttribute('role', 'alert');
    },
  );

  it('shows the generic message for an unknown failure', async () => {
    await setup(new HttpErrorResponse({ status: 500 }));
    await submitNewAdult();
    expect(await screen.findByText('Error al crear el alumno.')).toHaveAttribute('role', 'alert');
  });
});
