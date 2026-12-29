import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { BoxingGymAPIService, StudentCreate, StudentLevel } from '../../../core/api/students.service';
import { StudentsService } from './students.service';

const payload: StudentCreate = {
  full_name: 'Menor Prueba',
  birth_date: '2015-01-01',
  enrollment_date: '2026-01-01',
  level: StudentLevel.beginner,
};

function setup(error: HttpErrorResponse) {
  const api = {
    createStudentStudentsPost: vi.fn(() => throwError(() => error)),
    updateStudentStudentsStudentIdPatch: vi.fn(() => throwError(() => error)),
    deleteStudentStudentsStudentIdDelete: vi.fn(() => throwError(() => error)),
  };
  TestBed.configureTestingModule({ providers: [{ provide: BoxingGymAPIService, useValue: api }] });
  return TestBed.inject(StudentsService);
}

describe('StudentsService error messages', () => {
  it('shows the translated guardian message on create', () => {
    const service = setup(
      new HttpErrorResponse({
        status: 422,
        error: { detail: 'Guardian name, phone and email are required for students under 18' },
      }),
    );
    service.create(payload);
    expect(service.error()).toMatch(/tutor/i);
    expect(service.loading()).toBe(false);
  });

  it('shows the translated message when updating an email with an account', () => {
    const service = setup(
      new HttpErrorResponse({ status: 409, error: { detail: 'Student has system access; email cannot be changed' } }),
    );
    service.update('1', {});
    expect(service.error()).toBe('Este alumno tiene acceso a la app: no se le puede cambiar el email.');
  });

  it('shows the payments message on delete', () => {
    const service = setup(
      new HttpErrorResponse({ status: 409, error: { detail: 'Student has payments; deactivate instead' } }),
    );
    service.remove('1');
    expect(service.error()).toMatch(/pagos/);
  });

  it('keeps the generic message for an unknown failure', () => {
    const service = setup(new HttpErrorResponse({ status: 500 }));
    service.create(payload);
    expect(service.error()).toBe('Error al crear el alumno.');
  });
});
