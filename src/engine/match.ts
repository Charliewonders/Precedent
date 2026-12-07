import { FEATURE_KEYS, type Features, type Precedent } from "./types.ts";

/** How much each feature counts. Value, volume and price path separate tokens best. */
export const WEIGHTS: Record<keyof Features, number> = {
  logValue: 1.5,
  priceMove: 1.2,
  drawdown: 1,
  logVolume: 1.2,
  activeShare: 1,
  recentShare: 0.8,
};

/** Smallest scale we allow, so one tight feature cannot dominate the distance. */
const MIN_SCALE = 0.05;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

/** Robust spread of each feature: median absolute deviation, scaled to match a standard deviation. */
export function scales(corpus: readonly Precedent[]): Record<keyof Features, number> {
  const out = {} as Record<keyof Features, number>;
  for (const k of FEATURE_KEYS) {
    const xs = corpus.map((p) => p.features[k]);
    const m = median(xs);
    const mad = median(xs.map((x) => Math.abs(x - m))) * 1.4826;
    out[k] = Math.max(mad, MIN_SCALE);
  }
  return out;
}

export function distance(
  a: Features,
  b: Features,
  scale: Record<keyof Features, number>,
): number {
  let sum = 0;
  for (const k of FEATURE_KEYS) {
    const d = (a[k] - b[k]) / scale[k];
    sum += WEIGHTS[k] * d * d;
  }
  return Math.sqrt(sum);
}

export interface Lookalike {
  precedent: Precedent;
  distance: number;
}

/**
 * The k past pools that looked most like the query at the same checkpoint age.
 * The query's own pool is excluded so a token never counts as its own precedent.
 */
export function findLookalikes(
  query: Features,
  checkpointH: number,
  corpus: readonly Precedent[],
  opts: { k?: number; excludePool?: string; scale?: Record<keyof Features, number> } = {},
): Lookalike[] {
  const k = opts.k ?? 60;
  const pool = corpus.filter(
    (p) => p.checkpointH === checkpointH && p.pool !== opts.excludePool,
  );
  if (pool.length === 0) return [];
  const scale = opts.scale ?? scales(pool);
  return pool
    .map((precedent) => ({ precedent, distance: distance(query, precedent.features, scale) }))
    .sort((x, y) => x.distance - y.distance || x.precedent.pool.localeCompare(y.precedent.pool))
    .slice(0, k);
}
