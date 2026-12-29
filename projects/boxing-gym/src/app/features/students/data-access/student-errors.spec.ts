import { HttpErrorResponse } from '@angular/common/http';
import { STUDENT_ERROR_MESSAGES, studentErrorMessage } from './student-errors';

const fallback = 'Error genérico.';

function apiError(detail: unknown): HttpErrorResponse {
  return new HttpErrorResponse({ status: 409, error: { detail } });
}

describe('studentErrorMessage', () => {
  it.each(Object.entries(STUDENT_ERROR_MESSAGES))('translates the detail "%s"', (detail, message) => {
    expect(studentErrorMessage(apiError(detail), fallback)).toBe(message);
  });

  it('covers every stable detail of the API', () => {
    expect(Object.keys(STUDENT_ERROR_MESSAGES)).toEqual([
      'Guardian name, phone and email are required for students under 18',
      'Student has no email; add one before granting system access',
      'Invalid student data',
      'Email already registered',
      'Student has system access; email cannot be removed',
      'Student has system access; email cannot be changed',
      'Could not create system user',
      'Could not update system user',
      'Student changed during the request; reload and try again',
      'Student has payments; deactivate instead',
    ]);
  });

  it('uses the fallback for an unknown detail, a validation list or a network error', () => {
    expect(studentErrorMessage(apiError('Something new'), fallback)).toBe(fallback);
    expect(studentErrorMessage(apiError([{ msg: 'bad' }]), fallback)).toBe(fallback);
    expect(studentErrorMessage(new Error('offline'), fallback)).toBe(fallback);
  });
});
