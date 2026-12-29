import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'ds-form-field',
  standalone: true,
  templateUrl: './form-field.component.html',
  styleUrl: './form-field.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormFieldComponent {
  readonly label        = input.required<string>();
  readonly inputId      = input.required<string>();
  readonly hasError     = input<boolean>(false);
  readonly errorMessage = input<string>('');
  readonly hint         = input<string>('');

  /** Stable id of the error message; point the control's aria-describedby at it. */
  readonly errorId = computed(() => `${this.inputId()}-error`);
  /** Stable id of the hint, for callers that want to reference it. */
  readonly hintId = computed(() => `${this.inputId()}-hint`);
}
