/**
 * Build a small local corpus so the API works straight after cloning.
 *   npm run seed
 * Reads the pools listed in data/seed-pools.txt (public Solana addresses), fetches each one's first
 * 3 days of price history from CoinGecko, and writes data/history.jsonl and data/corpus.json.
 * Without a key this uses CoinGecko's free on-chain endpoint and takes about 15 minutes; with
 * COINGECKO_API_KEY in .env it takes under a minute. The full corpus comes from npm run backfill.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CoinGeckoClient } from "../src/coingecko/client.ts";
import { buildCorpus, corpusStats, packCorpus } from "../src/engine/corpus.ts";
import { CHECKPOINTS_H, cleanCandles } from "../src/engine/features.ts";
import { HORIZON_H } from "../src/engine/outcome.ts";
import { parsePools } from "../src/engine/parse.ts";
import type { History, PoolSnapshot } from "../src/engine/types.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(root, "data");
const H = 3_600_000;
// Enough history to know the outcome at the last checkpoint, plus one bar.
const WINDOW_MS = (CHECKPOINTS_H[CHECKPOINTS_H.length - 1]! + HORIZON_H + 1) * H;

// Never overwrite real data: the seed is for a fresh clone.
for (const f of ["corpus.json", "history.jsonl"]) {
  if (existsSync(join(DATA, f))) {
    console.log(`data/${f} already exists, so there is nothing to seed. Run npm run api.`);
    process.exit(0);
  }
}

const addresses = readFileSync(join(DATA, "seed-pools.txt"), "utf8").split("\n").map((l) => l.trim()).filter(Boolean);
const client = new CoinGeckoClient({ apiKey: process.env.COINGECKO_API_KEY });
const minutes = Math.ceil(((Math.ceil(addresses.length / 30) + addresses.length) * (client.hasKey ? 0.15 : 6.5)) / 60);
console.log(`Seeding ${addresses.length} pools from CoinGecko (${client.hasKey ? "API key" : "free endpoint"}), about ${minutes} min.`);

const meta = new Map<string, PoolSnapshot>();
for (let i = 0; i < addresses.length; i += 30) {
  for (const s of parsePools(await client.pools(addresses.slice(i, i + 30)), Date.now())) meta.set(s.pool, s);
}

const lines: string[] = [];
let failed = 0;
await Promise.all([...meta.values()].map(async (s) => {
  if (!(s.supply > 0)) return;
  const fetchedAt = Math.min(Date.now(), s.createdAt + WINDOW_MS);
  try {
    const body = (await client.ohlcv(s.pool, fetchedAt / 1000)) as { data?: { attributes?: { ohlcv_list?: unknown } } };
    const h: History = {
      pool: s.pool, token: s.token, name: s.name, dex: s.dex, createdAt: s.createdAt, supply: s.supply,
      fetchedAt, candles: cleanCandles(body.data?.attributes?.ohlcv_list),
    };
    lines.push(JSON.stringify(h));
    if (lines.length % 20 === 0) console.log(`${lines.length}/${meta.size}`);
  } catch (err) {
    failed++;
    console.warn(`${s.pool}: ${(err as Error).message}`);
  }
}));

writeFileSync(join(DATA, "history.jsonl"), lines.join("\n") + "\n");
const corpus = buildCorpus(lines);
writeFileSync(join(DATA, "corpus.json"), JSON.stringify({ builtAt: new Date().toISOString(), ...packCorpus(corpus) }));
console.log(`Done: ${lines.length} pools read, ${failed} failed. Precedents by checkpoint (hours):`, corpusStats(corpus));
console.log("Next: npm run api, then npm run dev and open http://localhost:5173");
