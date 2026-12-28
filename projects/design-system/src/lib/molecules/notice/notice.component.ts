import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Info, LucideAngularModule, LucideIconData, TriangleAlert } from 'lucide-angular';

export type NoticeTone = 'info' | 'warning';

const NOTICE_ICONS: Record<NoticeTone, LucideIconData> = {
  info: Info,
  warning: TriangleAlert,
};

/**
 * A short, persistent message inside the page flow (not a toast).
 *
 * - `info`: context the reader should know
 * - `warning`: a limit or risk the reader must not miss
 *
 * Text always uses the primary text colour; the tone shows in the border and the icon.
 */
@Component({
  selector: 'ds-notice',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './notice.component.html',
  styleUrl: './notice.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NoticeComponent {
  readonly tone = input<NoticeTone>('info');
  readonly heading = input<string>();

  readonly classes = computed(() => `notice notice--${this.tone()}`);
  readonly icon = computed(() => NOTICE_ICONS[this.tone()]);
}
