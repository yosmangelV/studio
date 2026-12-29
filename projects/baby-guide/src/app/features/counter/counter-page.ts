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
import { AlertWatcher } from './data-access/alert-watcher';
import { ScreenAwake } from './data-access/screen-awake';
import { CounterFacade } from './data-access/counter.facade';
import { CriterionTicker } from './data-access/criterion-ticker';
import { CounterDisplay } from './ui/counter-display/counter-display';
import { CriterionProgress } from './ui/criterion-progress/criterion-progress';
import { TimeToGoCard } from './ui/time-to-go-card/time-to-go-card';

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
    TimeToGoCard,
  ],
  providers: [CriterionTicker, CounterFacade, AlertWatcher, ScreenAwake],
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
  protected readonly alertWatcher = inject(AlertWatcher);
  protected readonly keepOpenHint = inject(ScreenAwake).supported
    ? null
    : 'Tu navegador puede apagar la pantalla.';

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

  protected onAlertDismissed(): void {
    this.alertWatcher.dismiss();
    // The dialog is removed from the DOM: put focus on the main button (WCAG 2.4.3).
    this.focusToggle();
  }

  protected undo(): void {
    this.facade.undoLast();
    // The undo button disappears with the last contraction: keep focus on the main button.
    if (this.facade.contractions().length === 0) {
      this.focusToggle();
    }
  }

  private focusToggle(): void {
    afterNextRender(() => this.toggleHost().nativeElement.querySelector('button')?.focus(), {
      injector: this.injector,
    });
  }
}
