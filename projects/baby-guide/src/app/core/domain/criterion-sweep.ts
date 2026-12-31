import { blocksNeeded, countInBlock, sustainMs, windowMs } from './criterion-grid';
import { Criterion, EpochMs } from './types';

/*
 * Internal single-pass evaluation of the criterion rule (not exported from the barrel).
 * `starts` is an ascending array of contraction start instants.
 *
 * Block i at instant t is [t - (i + 1) * W, t - i * W), so a start s moves from
 * block k - 1 into block k exactly at the instant s + k * W + 1 (k = 0 is when it
 * enters block 0). Those are the only instants where a block count changes, so
 * the sweep keeps one count per block (0 to N, block N is read by the entry
 * rule) and updates it event by event instead of recounting every block at
 * every instant. The sustained-duration condition can also turn true at the
 * instant just before an event (b = s + k * W), so both b and b + 1 are visited.
 *
 * Entry rule (the series has lasted the full sustained time): the blocks meet
 * and either block N, just before the window, also meets (the series started
 * earlier), or a start sits exactly at t - sustain. Within a run of instants
 * where every block 0..N-1 meets, the series start is fixed and its duration
 * only grows, so entry is monotone inside the run: `since` is the first
 * visited instant of the run where it holds.
 *
 * Cost: O(E log E) to order the E = n * (N + 2) events, then O(1) per event
 * plus O(log n) per visited instant for the exact edge check.
 */

/**
 * Visits, in ascending order and without repeats, every instant up to `until`
 * where the criterion state can change, plus the `extra` instants. For each it
 * calls `visit(t, since)`, where `since` is the start of the met run containing
 * `t`, or null when the criterion is not met at `t`. Stops when `visit` returns true.
 */
export function sweep(
  starts: readonly number[],
  c: Criterion,
  until: EpochMs,
  extra: readonly EpochMs[],
  visit: (t: EpochMs, since: EpochMs | null) => boolean,
): void {
  const n = blocksNeeded(c);
  const w = windowMs(c);
  const edgeOffset = sustainMs(c);

  // Events: start s enters block k at s + k * W + 1, for k = 0..N+1 (k = N + 1 leaves block N).
  const eventTimes: number[] = [];
  const eventBlocks: number[] = [];
  for (const s of starts) {
    for (let k = 0; k <= n + 1; k++) {
      const time = s + k * w + 1;
      if (time > until) break;
      eventTimes.push(time);
      eventBlocks.push(k);
    }
  }
  const order = Array.from(eventTimes.keys()).sort((a, b) => eventTimes[a] - eventTimes[b]);

  const instants = new Float64Array(eventTimes.length * 2 + extra.length);
  let size = 0;
  for (const time of eventTimes) {
    instants[size++] = time - 1;
    instants[size++] = time;
  }
  for (const time of extra) instants[size++] = time;
  instants.sort();

  const counts = new Array<number>(n + 1).fill(0);
  // Blocks 0..N-1 below minCount; the criterion's blocks meet when it is 0.
  let deficit = n;
  const add = (block: number, delta: number): void => {
    const before = counts[block];
    counts[block] = before + delta;
    if (block < n) {
      if (before < c.minCount && counts[block] >= c.minCount) deficit--;
      else if (before >= c.minCount && counts[block] < c.minCount) deficit++;
    }
  };

  let next = 0;
  let inRun = false;
  let since: EpochMs | null = null;
  let previous = Number.NaN;
  for (let i = 0; i < size; i++) {
    const t = instants[i];
    if (t === previous || t > until) continue;
    previous = t;
    while (next < order.length && eventTimes[order[next]] <= t) {
      const block = eventBlocks[order[next]];
      if (block > 0) add(block - 1, -1);
      if (block <= n) add(block, 1);
      next++;
    }
    if (deficit !== 0) {
      inRun = false;
      since = null;
    } else {
      if (!inRun) {
        inRun = true;
        since = null;
      }
      if (since === null) {
        const edge = t - edgeOffset;
        if (counts[n] >= c.minCount || countInBlock(starts, edge, edge + 1) > 0) since = t;
      }
    }
    if (visit(t, since)) return;
  }
}
