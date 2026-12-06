import { CHECKPOINTS_H } from "./features.ts";
import { precedentsFor } from "./outcome.ts";
import type { PoolSnapshot, Precedent } from "./types.ts";

/**
 * Build the precedent corpus from collector lines ({"cp": n, "s": PoolSnapshot}).
 * Bad lines are skipped. Pools are grouped and turned into precedents at each checkpoint.
 */
export function buildCorpus(lines: Iterable<string>): Precedent[] {
  const byPool = new Map<string, PoolSnapshot[]>();
  for (const line of lines) {
    if (!line.trim()) continue;
    let s: PoolSnapshot | undefined;
    try {
      s = (JSON.parse(line) as { s?: PoolSnapshot }).s;
    } catch {
      continue;
    }
    if (!s || typeof s.pool !== "string" || !(s.priceUsd > 0)) continue;
    const list = byPool.get(s.pool);
    if (list) list.push(s);
    else byPool.set(s.pool, [s]);
  }
  const out: Precedent[] = [];
  for (const snaps of byPool.values()) out.push(...precedentsFor(snaps, CHECKPOINTS_H));
  return out;
}

/** How many precedents exist at each checkpoint. Shown in the app so people see the evidence size. */
export function corpusStats(corpus: readonly Precedent[]): Record<number, number> {
  const out: Record<number, number> = {};
  for (const c of CHECKPOINTS_H) out[c] = 0;
  for (const p of corpus) out[p.checkpointH] = (out[p.checkpointH] ?? 0) + 1;
  return out;
}
