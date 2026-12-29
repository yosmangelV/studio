import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BadgeComponent, ButtonComponent } from 'design-system';
import { StudentLevel, StudentResponse } from '../../../../core/api/students.service';

interface StudentContact {
  /** Visible text prefix, so the meaning never relies on colour alone. */
  prefix: string | null;
  text: string;
}

interface StudentRow {
  student: StudentResponse;
  contact: StudentContact;
}

const NO_CONTACT = 'Sin contacto';
const GUARDIAN_PREFIX = 'Tutor:';

/** Contact precedence: own email, then the guardian's phone, then own phone, then nothing. */
function contactOf(student: StudentResponse): StudentContact {
  if (student.email) return { prefix: null, text: student.email };
  if (student.guardian_phone) return { prefix: GUARDIAN_PREFIX, text: student.guardian_phone };
  if (student.phone) return { prefix: null, text: student.phone };
  return { prefix: null, text: NO_CONTACT };
}

@Component({
  selector: 'app-student-list',
  standalone: true,
  imports: [BadgeComponent, ButtonComponent],
  templateUrl: './student-list.component.html',
  styleUrl: './student-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentListComponent {
  readonly students = input.required<StudentResponse[]>();
  protected readonly rows = computed<StudentRow[]>(() =>
    this.students().map(student => ({ student, contact: contactOf(student) })),
  );
  /** Edit and delete are admin-only; instructors get a read-only roster. */
  readonly canEdit = input(false);

  readonly edit = output<StudentResponse>();
  readonly deletedStudent = output<string>();

  protected readonly levelLabels: Record<StudentLevel, string> = {
    beginner: 'Principiante',
    intermediate: 'Intermedio',
    advanced: 'Avanzado',
  };

  protected readonly levelVariants: Record<StudentLevel, 'default' | 'warning' | 'success'> = {
    beginner: 'default',
    intermediate: 'warning',
    advanced: 'success',
  };
}
