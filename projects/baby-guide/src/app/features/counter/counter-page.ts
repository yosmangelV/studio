import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { ButtonComponent, NoticeComponent, StripedListComponent } from 'design-system';
import { CounterFacade } from './data-access/counter.facade';
import { CriterionTicker } from './data-access/criterion-ticker';
import { CounterDisplay } from './ui/counter-display/counter-display';
import { CriterionProgress } from './ui/criterion-progress/criterion-progress';

const STORAGE_MESSAGES = {
  recovered: 'No se pudo recuperar la sesión anterior; empieza una nueva.',
  unavailable: 'No se pudo guardar: los datos no persistirán.',
  'save-failed': 'No se pudo guardar: los datos no persistirán.',
} as const;

/** Smart component: wires the facade to the presentational pieces. */
@Component({
  selector: 'app-counter-page',
  imports: [
    ButtonComponent,
    NoticeComponent,
    StripedListComponent,
    CounterDisplay,
    CriterionProgress,
  ],
  providers: [CriterionTicker, CounterFacade],
  templateUrl: './counter-page.html',
  styleUrl: './counter-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CounterPage {
  protected readonly facade = inject(CounterFacade);
  private readonly injector = inject(Injector);
  private readonly toggleHost = viewChild.required('toggle', {
    read: ElementRef<HTMLElement>,
  });

  protected readonly toggleLabel = computed(() =>
    this.facade.inProgress() ? 'Termina contracción' : 'Empieza contracción',
  );
  protected readonly toggleVariant = computed(() =>
    this.facade.inProgress() ? 'danger' : 'primary',
  );
  protected readonly hasContractions = computed(() => this.facade.contractions().length > 0);
  protected readonly count = computed(() => this.facade.contractions().length);
  protected readonly storageMessage = computed(() => {
    const notice = this.facade.storageNotice();
    return notice === null ? null : STORAGE_MESSAGES[notice];
  });

  protected undo(): void {
    this.facade.undoLast();
    // The undo button disappears with the last contraction: keep focus on the main button.
    if (this.facade.contractions().length === 0) {
      afterNextRender(() => this.toggleHost().nativeElement.querySelector('button')?.focus(), {
        injector: this.injector,
      });
    }
  }
}
