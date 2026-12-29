import { HttpErrorResponse } from '@angular/common/http';

/**
 * Stable `detail` strings from `apps/boxing-gym-api/app/students/service.py`, translated for the panel.
 * Keep the keys identical to the API constants: a changed detail falls back to the generic message.
 */
export const STUDENT_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  'Guardian name, phone and email are required for students under 18':
    'Los menores de 18 años necesitan nombre, teléfono y email del tutor. Completa los datos del tutor para guardar.',
  'Student has no email; add one before granting system access':
    'Añade un email al alumno antes de darle acceso a la app.',
  'Invalid student data': 'Los datos del alumno no son válidos. Revisa el formulario.',
  'Email already registered': 'Ya hay un alumno con ese email.',
  'Student has system access; email cannot be removed':
    'Este alumno tiene acceso a la app: no se le puede quitar el email.',
  'Student has system access; email cannot be changed':
    'Este alumno tiene acceso a la app: no se le puede cambiar el email.',
  'Could not create system user':
    'No se pudo crear el acceso a la app. Inténtalo de nuevo en unos minutos.',
  'Could not update system user':
    'No se pudo actualizar el acceso a la app. Inténtalo de nuevo en unos minutos.',
  'Student changed during the request; reload and try again':
    'La ficha cambió mientras guardabas. Recarga y vuelve a intentarlo.',
  'Student has payments; deactivate instead':
    'El alumno tiene pagos registrados: desactívalo en lugar de eliminarlo.',
};

/** Message for an API error: the translated `detail` when known, otherwise `fallback`. */
export function studentErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  const detail: unknown = error.error?.detail;
  return (typeof detail === 'string' && STUDENT_ERROR_MESSAGES[detail]) || fallback;
}
