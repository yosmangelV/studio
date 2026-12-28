import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BoxingGymAPIService } from '../../../core/api/students.service';

/** Maximum page size the students API accepts. */
export const STUDENT_LOOKUP_LIMIT = 100;

export interface StudentOption {
  id: string;
  name: string;
}

export interface StudentLookupResult {
  options: StudentOption[];
  /** Matches the API reported for the search, inactive ones included. */
  total: number;
}

/**
 * Read-only student search for pickers. It keeps no state, so it never touches the
 * pagination or search of the Students screen (which owns `StudentsService`).
 */
@Injectable({ providedIn: 'root' })
export class StudentLookupService {
  private readonly api = inject(BoxingGymAPIService);

  search(term: string): Observable<StudentLookupResult> {
    const search = term.trim();
    const params = search
      ? { search, limit: STUDENT_LOOKUP_LIMIT }
      : { limit: STUDENT_LOOKUP_LIMIT };
    return this.api.listStudentsStudentsGet(params).pipe(
      map(page => ({
        // The API has no is_active filter, so inactive students are dropped here.
        options: (page.data ?? [])
          .filter(student => student.is_active !== false)
          .map(student => ({ id: student.id, name: student.full_name })),
        total: page.total,
      })),
    );
  }
}
