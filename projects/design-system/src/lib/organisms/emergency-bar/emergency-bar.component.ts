import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideAngularModule, Phone } from 'lucide-angular';

export type EmergencyCallTone = 'danger' | 'neutral';

export interface EmergencyCall {
  id: string;
  label: string;
  phone: string;
  tone: EmergencyCallTone;
}

interface EmergencyCallLink {
  id: string;
  label: string;
  href: string;
  classes: string;
}

const NON_DIALABLE = /[^0-9+]/g;
// E.164 shape: optional leading +, then 3 to 15 digits.
const DIALABLE = /^\+?\d{3,15}$/;

/**
 * A strip of one-tap call links for urgent situations.
 *
 * The bar has no positioning of its own: the host decides whether it is sticky or fixed.
 * Phone numbers may be typed by the user, so each is reduced to digits and `+` before it
 * becomes a `tel:` link; a call that is not a valid number afterwards (3 to 15 digits, `+` only
 * first) is not rendered.
 *
 * Hosts that pin the bar must reserve space for it (bottom padding or `scroll-padding-bottom`)
 * so it never covers a focused element (WCAG 2.4.11). Anything projected into the slot must
 * be at least 44px tall: use `ds-button`.
 * Extra actions can be projected after the calls.
 */
@Component({
  selector: 'ds-emergency-bar',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './emergency-bar.component.html',
  styleUrl: './emergency-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmergencyBarComponent {
  readonly calls = input.required<readonly EmergencyCall[]>();
  readonly label = input('Llamadas de emergencia');

  readonly phoneIcon = Phone;

  readonly links = computed<EmergencyCallLink[]>(() =>
    this.calls().flatMap((call) => {
      const raw = typeof call.phone === 'string' ? call.phone : '';
      const dialable = raw.replace(NON_DIALABLE, '');
      if (!DIALABLE.test(dialable)) return [];
      return [
        {
          id: call.id,
          label: call.label,
          href: `tel:${dialable}`,
          classes: `emergency-bar__call emergency-bar__call--${call.tone}`,
        },
      ];
    }),
  );
}
