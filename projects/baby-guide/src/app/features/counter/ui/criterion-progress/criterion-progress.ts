import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NoticeComponent } from 'design-system';
import { Criterion, CriterionProgressView } from '../../../../core';

/** Presentational: how close the contractions are to the chosen criterion. */
@Component({
  selector: 'app-criterion-progress',
  imports: [NoticeComponent],
  templateUrl: './criterion-progress.html',
  styleUrl: './criterion-progress.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CriterionProgress {
  readonly view = input.required<CriterionProgressView>();
  readonly criterion = input.required<Criterion>();

  protected readonly criterionText = computed(() => {
    const { minCount, windowMin, sustainMin } = this.criterion();
    return `${minCount} contracciones en ${windowMin} min durante ${sustainMin} min`;
  });
}
