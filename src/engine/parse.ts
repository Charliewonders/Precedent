import type { PoolSnapshot } from "./types.ts";

type Json = Record<string, unknown>;

function obj(v: unknown): Json {
  return v !== null && typeof v === "object" ? (v as Json) : {};
}

/** CoinGecko sends numbers as strings, sometimes null. Anything unusable becomes NaN. */
function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() !== "") return Number(v);
  return NaN;
}

function count(v: unknown): number {
  const n = num(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Strip the "solana_" prefix CoinGecko puts on ids. */
function bareId(v: unknown): string {
  const s = typeof v === "string" ? v : "";
  const i = s.indexOf("_");
  return i >= 0 ? s.slice(i + 1) : s;
}

/**
 * Turn one pool object from CoinGecko on-chain data (new_pools, pools/multi, pools/{address})
 * into a snapshot. Returns null when the pool lacks the basics we need to compare it fairly.
 */
export function parsePool(item: unknown, observedAt: number): PoolSnapshot | null {
  const it = obj(item);
  const a = obj(it.attributes);
  const rel = obj(it.relationships);
  const tx = obj(a.transactions);
  const h1 = obj(tx.h1);
  const h24 = obj(tx.h24);
  const vol = obj(a.volume_usd);
  const change = obj(a.price_change_percentage);

  const pool = typeof a.address === "string" ? a.address : bareId(it.id);
  const token = bareId(obj(obj(rel.base_token).data).id);
  const createdAt = Date.parse(typeof a.pool_created_at === "string" ? a.pool_created_at : "");
  const priceUsd = num(a.base_token_price_usd);
  const liquidityUsd = num(a.reserve_in_usd);

  if (!pool || !token) return null;
  if (!Number.isFinite(createdAt) || createdAt > observedAt + 60_000) return null;
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return null;
  if (!Number.isFinite(liquidityUsd) || liquidityUsd < 0) return null;

  // FDV can be missing; fall back to market cap, then to liquidity so ratios stay defined.
  let fdvUsd = num(a.fdv_usd);
  if (!Number.isFinite(fdvUsd) || fdvUsd <= 0) fdvUsd = num(a.market_cap_usd);
  // Token supply, so past prices can be turned into past values. Unknown when no FDV or cap.
  const supply = Number.isFinite(fdvUsd) && fdvUsd > 0 ? fdvUsd / priceUsd : NaN;
  if (!Number.isFinite(fdvUsd) || fdvUsd <= 0) fdvUsd = liquidityUsd;

  const pct = (v: unknown) => {
    const n = num(v);
    return Number.isFinite(n) ? n : 0;
  };

  return {
    pool,
    token,
    name: typeof a.name === "string" ? a.name : "",
    dex: bareId(obj(obj(rel.dex).data).id) || String(obj(obj(rel.dex).data).id ?? ""),
    createdAt,
    observedAt,
    priceUsd,
    liquidityUsd,
    fdvUsd,
    supply,
    volumeH1: count(vol.h1),
    volumeH24: count(vol.h24),
    buysH1: count(h1.buys),
    sellsH1: count(h1.sells),
    tradersH24: count(h24.unique_traders ?? count(h24.buyers) + count(h24.sellers)),
    priceChangeH1: pct(change.h1),
    priceChangeH24: pct(change.h24),
  };
}

/** Parse a whole response body ({ data: [...] } or { data: {...} }). Bad items are skipped. */
export function parsePools(body: unknown, observedAt: number): PoolSnapshot[] {
  const data = obj(body).data;
  const items = Array.isArray(data) ? data : data ? [data] : [];
  const out: PoolSnapshot[] = [];
  for (const item of items) {
    const s = parsePool(item, observedAt);
    if (s) out.push(s);
  }
  return out;
}

export function ageHours(s: PoolSnapshot): number {
  return Math.max(0, (s.observedAt - s.createdAt) / 3_600_000);
}
