import { findLookalikes } from "./match.ts";
import type { Band, Precedent } from "./types.ts";

export interface BacktestRow {
  checkpointH: number;
  tested: number;
  baseRate: number; // share wiped out in the training set
  brierLookalike: number; // lower is better
  brierBase: number;
  skill: number; // 1 - brierLookalike / brierBase; above 0 means lookalikes beat the base rate
  calibration: Array<{ from: number; to: number; count: number; predicted: number; actual: number }>;
}

/**
 * Honest test of the method: for tokens in the test set, predict the share that end "wiped out"
 * from their lookalikes in the training set only, and compare with using the overall rate.
 */
export function backtest(
  train: readonly Precedent[],
  test: readonly Precedent[],
  checkpoints: readonly number[],
  opts: { k?: number; target?: Band; minLookalikes?: number } = {},
): BacktestRow[] {
  const target = opts.target ?? "wiped";
  const k = opts.k ?? 60;
  const rows: BacktestRow[] = [];
  for (const cp of checkpoints) {
    const tr = train.filter((p) => p.checkpointH === cp);
    const te = test.filter((p) => p.checkpointH === cp);
    if (tr.length < (opts.minLookalikes ?? 20) || te.length === 0) continue;
    const base = tr.filter((p) => p.band === target).length / tr.length;
    const buckets = Array.from({ length: 5 }, (_, i) => ({ from: i / 5, to: (i + 1) / 5, count: 0, predicted: 0, actual: 0 }));
    let bl = 0;
    let bb = 0;
    for (const p of te) {
      const list = findLookalikes(p.features, cp, tr, { k });
      const pred = list.filter((l) => l.precedent.band === target).length / list.length;
      const y = p.band === target ? 1 : 0;
      bl += (pred - y) ** 2;
      bb += (base - y) ** 2;
      const b = buckets[Math.min(4, Math.floor(pred * 5))]!;
      b.count++;
      b.predicted += pred;
      b.actual += y;
    }
    rows.push({
      checkpointH: cp,
      tested: te.length,
      baseRate: base,
      brierLookalike: bl / te.length,
      brierBase: bb / te.length,
      skill: bb > 0 ? 1 - bl / bb : 0,
      calibration: buckets
        .filter((b) => b.count > 0)
        .map((b) => ({ ...b, predicted: b.predicted / b.count, actual: b.actual / b.count })),
    });
  }
  return rows;
}
