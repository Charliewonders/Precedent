/**
 * Rebuild all 60 lookalikes behind docs/sample-result.json, hour by hour, for the replay and the tappable grid.
 *   npm run sample:detail
 * Uses the same engine call as the API at the same moment (savedAt), then checks the band counts match.
 * Writes docs/sample-detail.json and docs/sample-detail.js. Every value is real; nothing is invented.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CoinGeckoClient } from "../src/coingecko/client.ts";
import { buildCorpus } from "../src/engine/corpus.ts";
import { barsUntil, cleanCandles, featuresAt, nearestCheckpoint } from "../src/engine/features.ts";
import { findLookalikes } from "../src/engine/match.ts";
import { ABANDONED_H, band, HORIZON_H } from "../src/engine/outcome.ts";
import { parsePools } from "../src/engine/parse.ts";
import type { Band, Candle, History } from "../src/engine/types.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sample = JSON.parse(readFileSync(join(root, "docs", "sample-result.json"), "utf8"));
const now = Date.parse(sample.savedAt);
const token: string = sample.result.token.address;
const poolAddr: string = sample.result.pool.address;

const lines = readFileSync(join(root, "data", "history.jsonl"), "utf8").split("\n");
const corpus = buildCorpus(lines);
const histories = new Map<string, History>();
for (const l of lines) {
  if (!l.trim()) continue;
  try {
    const h = JSON.parse(l) as History;
    histories.set(h.pool, h);
  } catch {
    // skip
  }
}

const client = new CoinGeckoClient({ apiKey: process.env.COINGECKO_API_KEY });
const pool = parsePools(await client.tokenPools(token), now).find((p) => p.pool === poolAddr);
if (!pool) throw new Error("Pool not found");
const raw = (await client.ohlcv(poolAddr)) as { data?: { attributes?: { ohlcv_list?: unknown } } };
const candles = cleanCandles(raw.data?.attributes?.ohlcv_list);
const f = featuresAt(candles, pool.createdAt, now, pool.supply);
if (!f) throw new Error("No features");
const cp = nearestCheckpoint((now - pool.createdAt) / 3_600_000);
const list = findLookalikes(f, cp, corpus, { excludePool: poolAddr });

const close = (cs: readonly Candle[], ms: number) => {
  const b = barsUntil(cs, ms);
  return b.length ? b[b.length - 1]! : null;
};

const SHORT: Record<Band, string> = { wiped: "w", lost: "l", held: "h", doubled: "d", moon: "m" };
let mismatch = 0;
const items = list.map((l) => {
  const p = l.precedent;
  const h = histories.get(p.pool)!;
  const start = h.createdAt + p.checkpointH * 3_600_000;
  const p0 = close(h.candles, start)![4];
  const lastTrade = h.candles.filter((c) => c[0] * 1000 <= start + HORIZON_H * 3_600_000).at(-1)!;
  const lastTradeH = Math.max(0, (lastTrade[0] * 1000 - start) / 3_600_000);
  const ratio: number[] = [];
  let states = "";
  for (let t = 0; t <= HORIZON_H; t++) {
    const c = close(h.candles, start + t * 3_600_000)!;
    const r = c[4] / p0;
    ratio.push(Number(r.toPrecision(4)));
    // At hour t: abandoned once nobody traded for a day, else the band of the change so far.
    const quiet = t - lastTradeH >= ABANDONED_H;
    states += SHORT[band(r - 1, quiet)];
  }
  if (states.at(-1) !== SHORT[p.band]) mismatch++;
  return {
    pool: p.pool,
    name: p.name.replace(/ \/ SOL$/, ""),
    band: p.band,
    change: Number(p.change.toFixed(4)),
    lastTradeH: Number(lastTradeH.toFixed(2)),
    states,
    ratio,
  };
});

const counts = Object.fromEntries(["wiped", "lost", "held", "doubled", "moon"].map((b) => [b, items.filter((i) => i.band === b).length]));
const saved = Object.fromEntries(sample.result.verdict.bands.map((b: { band: string; count: number }) => [b.band, b.count]));
console.log("checkpoint", cp, "lookalikes", items.length, "counts", JSON.stringify(counts), "saved", JSON.stringify(saved), "replay end mismatches", mismatch);
if (JSON.stringify(counts) !== JSON.stringify(saved)) throw new Error("Counts differ from the saved verdict");

const out = { savedAt: sample.savedAt, token: sample.result.token.name, checkpointH: cp, horizonH: HORIZON_H, items };
writeFileSync(join(root, "docs", "sample-detail.json"), JSON.stringify(out));
writeFileSync(join(root, "docs", "sample-detail.js"), `window.DETAIL = ${JSON.stringify(out)};\n`);

// 100 real tokens for the home grid: an even spread of 1-hour precedents, ordered worst to best.
const ones = corpus.filter((p) => p.checkpointH === 1);
const step = Math.floor(ones.length / 100);
const hundred = Array.from({ length: 100 }, (_, i) => ones[i * step]!).map((p) => ({
  name: p.name.replace(/ \/ SOL$/, ""),
  band: p.band,
  change: Number(p.change.toFixed(3)),
}));
writeFileSync(join(root, "docs", "sample-hundred.js"), `window.HUNDRED = ${JSON.stringify(hundred)};\n`);
console.log("hundred", JSON.stringify(Object.fromEntries(["wiped", "lost", "held", "doubled", "moon"].map((b) => [b, hundred.filter((x) => x.band === b).length]))));
