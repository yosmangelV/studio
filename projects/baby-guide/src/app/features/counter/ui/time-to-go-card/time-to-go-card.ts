import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ButtonComponent } from 'design-system';
import { EMERGENCY_NUMBER, EpochMs, formatClock } from '../../../../core';

/**
 * The card usually opens right after the user taps "Termina contracción". For this long the
 * content ignores pointer input, so a second tap on that spot cannot dismiss the card or start
 * a call by accident (WCAG 2.5.2). The keyboard is not blocked.
 */
export const TAP_GUARD_MS = 600;

/**
 * Presentational: the full-screen "time to go" card. It is a native modal `<dialog>`, so the
 * rest of the page is inert while it is open and Escape closes it like "Entendido".
 * It only renders while the parent keeps it in the template.
 */
@Component({
  selector: 'app-time-to-go-card',
  imports: [ButtonComponent],
  templateUrl: './time-to-go-card.html',
  styleUrl: './time-to-go-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimeToGoCard {
  /** Instant the criterion started to be met. */
  readonly since = input.required<EpochMs>();
  /** Emits once the card is on screen. */
  readonly shown = output<void>();
  /** Emits when the user closes the card (button or Escape). */
  readonly dismissed = output<void>();

  /** True while pointer input is ignored (see `TAP_GUARD_MS`). */
  protected readonly guarded = signal(true);
  private dismissedEmitted = false;

  protected readonly sinceText = computed(() => formatClock(this.since()));
  protected readonly callHref = `tel:${EMERGENCY_NUMBER}`;
  protected readonly callLabel = `Llamar al ${EMERGENCY_NUMBER}`;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  constructor() {
    const guardTimer = setTimeout(() => this.guarded.set(false), TAP_GUARD_MS);
    inject(DestroyRef).onDestroy(() => clearTimeout(guardTimer));
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      // Not on the call link: a stressed tap on Enter must not start a call by accident.
      this.heading().nativeElement.focus();
      this.shown.emit();
    });
  }

  /** Closes the native dialog so the browser can restore focus; `close` then emits `dismissed`. */
  protected dismiss(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open && typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
      this.emitDismissed();
    }
  }

  /** Native `close` event (button or Escape). Emits once. */
  protected emitDismissed(): void {
    if (this.dismissedEmitted) return;
    this.dismissedEmitted = true;
    this.dismissed.emit();
  }
}
