import { CHECKPOINTS_H } from "./features.ts";
import { HORIZON_H, precedentsFromHistory } from "./outcome.ts";
import type { History, Precedent } from "./types.ts";

/**
 * Build the precedent corpus from backfill lines (one History per line).
 * Bad lines are skipped; if a pool appears twice, the latest read wins.
 */
export function buildCorpus(lines: Iterable<string>, horizonH = HORIZON_H): Precedent[] {
  const latest = new Map<string, History>();
  for (const line of lines) {
    if (!line.trim()) continue;
    let h: History;
    try {
      h = JSON.parse(line) as History;
    } catch {
      continue;
    }
    if (!h || typeof h.pool !== "string" || !Array.isArray(h.candles)) continue;
    const prev = latest.get(h.pool);
    if (!prev || prev.fetchedAt < h.fetchedAt) latest.set(h.pool, h);
  }
  const out: Precedent[] = [];
  for (const h of latest.values()) out.push(...precedentsFromHistory(h, CHECKPOINTS_H, horizonH));
  return out;
}

/** How many precedents exist at each checkpoint. Shown in the app so people see the evidence size. */
export function corpusStats(corpus: readonly Precedent[]): Record<number, number> {
  const out: Record<number, number> = {};
  for (const c of CHECKPOINTS_H) out[c] = 0;
  for (const p of corpus) out[p.checkpointH] = (out[p.checkpointH] ?? 0) + 1;
  return out;
}
