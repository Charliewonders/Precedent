import { CHECKPOINTS_H } from "./features.ts";
import { HORIZON_H, precedentsFromHistory } from "./outcome.ts";
import { BANDS, FEATURE_KEYS, type Band, type History, type Precedent } from "./types.ts";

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

/**
 * Compact storage for the hosted API. One row per precedent; the hourly path is kept as
 * differences of ln(price) in hundredths (1% steps), which turns flat stretches into zeros.
 */
type Row = [string, string, number, number, number, number, number[], number, number[]];
const sig = (x: number) => Number(x.toPrecision(4));

export function packCorpus(corpus: readonly Precedent[]): { v: 1; bands: readonly Band[]; rows: Row[] } {
  const rows = corpus.map((p): Row => {
    const q: number[] = [];
    let prev = 0;
    for (const r of p.ratio ?? []) {
      const v = Math.round(Math.log(Math.max(r, 1e-12)) * 100);
      q.push(v - prev);
      prev = v;
    }
    return [p.pool, p.name, p.checkpointH, p.horizonH, BANDS.indexOf(p.band), sig(p.change), FEATURE_KEYS.map((k) => sig(p.features[k])), p.lastTradeH ?? -1, q];
  });
  return { v: 1, bands: BANDS, rows };
}

export function unpackCorpus(packed: { v: number; rows: Row[] }): Precedent[] {
  if (packed.v !== 1) throw new Error(`Unknown corpus version ${packed.v}`);
  return packed.rows.map(([pool, name, checkpointH, horizonH, b, change, f, lastTradeH, q]) => {
    const features = Object.fromEntries(FEATURE_KEYS.map((k, i) => [k, f[i]!])) as unknown as Precedent["features"];
    let v = 0;
    const ratio = q.map((d) => {
      v += d;
      return Number(Math.exp(v / 100).toPrecision(4));
    });
    return {
      pool, name, checkpointH, horizonH, band: BANDS[b]!, change, features,
      ...(ratio.length ? { ratio } : {}),
      ...(lastTradeH >= 0 ? { lastTradeH } : {}),
    };
  });
}
