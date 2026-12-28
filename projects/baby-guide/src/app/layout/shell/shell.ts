import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, viewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { EmergencyBarComponent } from 'design-system';
import { buildEmergencyCalls, SETTINGS_PHONE } from '../../core';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, EmergencyBarComponent],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell {
  private readonly hospitalPhone = inject(SETTINGS_PHONE);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  protected readonly emergencyCalls = computed(() =>
    buildEmergencyCalls({ hospitalPhone: this.hospitalPhone() }),
  );

  /** Moves focus to main without navigating: with `<base href="/">` a bare `#main` would leave the current route. */
  protected skipToMain(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
