import { toObservable, toSignal } from '@angular/core/rxjs-interop';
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
  viewChild,
  ElementRef,
  Injector,
  afterNextRender,
} from '@angular/core';
import { catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import {
  StudentLookupResult,
  StudentLookupService,
  StudentOption,
} from '../../data-access/student-lookup.service';

const SEARCH_DEBOUNCE_MS = 250;

interface LookupState {
  loading: boolean;
  error: boolean;
  result: StudentLookupResult;
}

const EMPTY_RESULT: StudentLookupResult = { options: [], total: 0, truncated: false };

/**
 * Searchable student picker (ARIA 1.2 editable combobox with a listbox popup).
 * A native `<datalist>` was rejected: it cannot map a label back to a student id
 * (two students can share a name), is announced inconsistently by screen readers
 * and cannot be styled with the design tokens.
 */
@Component({
  selector: 'app-student-picker',
  standalone: true,
  templateUrl: './student-picker.component.html',
  styleUrl: './student-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentPickerComponent {
  private readonly lookup = inject(StudentLookupService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly inputId = input('student-picker');
  readonly invalid = input(false);
  /** Id of the element describing the field (hint about required fields). */
  readonly describedBy = input<string | null>(null);
  /** Always offered and selected on start, even when it is not in the search results. */
  readonly prefilled = input<StudentOption | null>(null);

  readonly studentSelected = output<StudentOption | null>();

  private readonly inputEl = viewChild.required<ElementRef<HTMLInputElement>>('searchInput');

  protected readonly listboxId = computed(() => `${this.inputId()}-listbox`);

  protected readonly query = signal('');
  protected readonly selected = signal<StudentOption | null>(null);
  protected readonly open = signal(false);
  protected readonly activeIndex = signal(-1);

  private readonly state = toSignal(
    toObservable(this.query).pipe(
      debounceTime(SEARCH_DEBOUNCE_MS),
      map(term => term.trim()),
      distinctUntilChanged(),
      switchMap(term =>
        this.lookup.search(term).pipe(
          map((result): LookupState => ({ loading: false, error: false, result })),
          catchError(() => of<LookupState>({ loading: false, error: true, result: EMPTY_RESULT })),
          startWith<LookupState>({ loading: true, error: false, result: EMPTY_RESULT }),
        ),
      ),
    ),
    { initialValue: { loading: true, error: false, result: EMPTY_RESULT } as LookupState },
  );

  protected readonly loading = computed(() => this.state().loading);
  protected readonly error = computed(() => this.state().error);

  protected readonly options = computed<StudentOption[]>(() => {
    const found = this.state().result.options;
    const prefilled = this.prefilled();
    const term = this.query().trim().toLowerCase();
    const keepPrefilled =
      prefilled && !found.some(o => o.id === prefilled.id) &&
      (!term || prefilled.name.toLowerCase().includes(term));
    return keepPrefilled ? [prefilled, ...found] : found;
  });

  protected readonly rows = computed(() =>
    this.options().map((option, index) => ({
      ...option,
      optionId: `${this.inputId()}-option-${index}`,
      active: index === this.activeIndex(),
      selected: option.id === this.selected()?.id,
    })),
  );

  protected readonly activeOptionId = computed(() => this.rows()[this.activeIndex()]?.optionId ?? null);

  /** The popup is only expanded when it has something to show. */
  protected readonly expanded = computed(() => this.open() && this.rows().length > 0);

  protected readonly truncated = computed(() => this.state().result.truncated);

  protected readonly emptyMessage = computed(() =>
    this.error() ? 'No se pudieron cargar los alumnos.' : 'Sin resultados.',
  );

  protected readonly status = computed(() => {
    const selected = this.selected();
    if (selected) return `Alumno seleccionado: ${selected.name}`;
    // Searches are silent while the list is closed: nothing visible changes for the user.
    if (!this.open()) return '';
    if (this.loading()) return 'Buscando alumnos…';
    if (this.error()) return 'No se pudieron cargar los alumnos.';
    const count = this.options().length;
    return count === 0 ? 'Sin resultados.' : `${count} alumnos disponibles.`;
  });

  constructor() {
    // Keep the option reached with the arrow keys in view, wrapping from first to last included.
    effect(() => {
      const id = this.activeOptionId();
      if (!id) return;
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`)?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' }),
        { injector: this.injector },
      );
    });

    // New results invalidate the highlighted option.
    effect(() => {
      this.options();
      untracked(() => this.activeIndex.set(-1));
    });

    // Selecting the prefilled student once it is provided (e.g. "Registrar pago" on a row).
    effect(() => {
      const prefilled = this.prefilled();
      if (prefilled) untracked(() => this.choose(prefilled));
    });
  }

  focus(): void {
    this.inputEl().nativeElement.focus();
  }

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.query.set(value);
    if (this.selected()) {
      this.selected.set(null);
      this.studentSelected.emit(null);
    }
    this.open.set(true);
    this.activeIndex.set(-1);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const last = this.options().length - 1;
    if (last < 0 && event.key !== 'Escape') return;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.open.set(true);
        this.activeIndex.update(i => (i >= last ? 0 : i + 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.open.set(true);
        this.activeIndex.update(i => (i <= 0 ? last : i - 1));
        break;
      case 'Enter': {
        const active = this.options()[this.activeIndex()];
        if (this.open() && active) {
          event.preventDefault();
          this.choose(active);
        }
        break;
      }
      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          this.open.set(false);
        }
        break;
    }
  }

  protected onFocus(): void {
    if (!this.selected()) this.open.set(true);
  }

  protected onBlur(): void {
    this.open.set(false);
  }

  /** mousedown keeps the input focused, so the blur does not close the list before the click. */
  protected onOptionMouseDown(event: MouseEvent): void {
    event.preventDefault();
  }

  protected choose(option: StudentOption): void {
    this.selected.set(option);
    this.query.set(option.name);
    this.open.set(false);
    this.activeIndex.set(-1);
    this.studentSelected.emit({ id: option.id, name: option.name });
  }
}
