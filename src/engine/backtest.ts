import { findLookalikes, scales } from "./match.ts";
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
  opts: { k?: number; target?: Band; minLookalikes?: number; maxTests?: number; prior?: number } = {},
): BacktestRow[] {
  const target = opts.target ?? "wiped";
  const k = opts.k ?? 60;
  const rows: BacktestRow[] = [];
  for (const cp of checkpoints) {
    const tr = train.filter((p) => p.checkpointH === cp);
    const allTe = test.filter((p) => p.checkpointH === cp);
    // A fixed, evenly spread sample keeps the run short and repeatable.
    const step = Math.max(1, Math.ceil(allTe.length / (opts.maxTests ?? 2000)));
    const te = allTe.filter((_, i) => i % step === 0);
    if (tr.length < (opts.minLookalikes ?? 20) || te.length === 0) continue;
    const base = tr.filter((p) => p.band === target).length / tr.length;
    const buckets = Array.from({ length: 5 }, (_, i) => ({ from: i / 5, to: (i + 1) / 5, count: 0, predicted: 0, actual: 0 }));
    const scale = scales(tr);
    let bl = 0;
    let bb = 0;
    for (const p of te) {
      const list = findLookalikes(p.features, cp, tr, { k, scale });
      // `prior` pseudo-tokens at the base rate pull small or odd samples back toward it.
      const m = opts.prior ?? 0;
      const pred = (list.filter((l) => l.precedent.band === target).length + m * base) / (list.length + m);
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
