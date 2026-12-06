/**
 * Precedent backfill. Builds the record of what happened to past Solana tokens.
 *
 *   npm run backfill            list new pools (all pages CoinGecko serves, about 3 days),
 *                               then fetch price history for old-enough pools
 *   npm run backfill -- --history-only   skip the page crawl
 *
 * Writes data/pools.jsonl (pool list) and data/history.jsonl (one History per line).
 * Needs COINGECKO_API_KEY (Analyst plan) in .env. Safe to stop and re-run: it resumes.
 * SAMPLE=0.5 (default) fetches history for half of the pools, chosen by address, to save quota.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { CoinGeckoClient } from "../src/coingecko/client.ts";
import { cleanCandles, CHECKPOINTS_H } from "../src/engine/features.ts";
import { HORIZON_H } from "../src/engine/outcome.ts";
import { parsePools } from "../src/engine/parse.ts";
import type { History, PoolSnapshot } from "../src/engine/types.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(root, "data");
const POOLS = join(DATA, "pools.jsonl");
const HISTORY = join(DATA, "history.jsonl");
const SNAPSHOTS = join(DATA, "snapshots.jsonl");
const SAMPLE = Number(process.env.SAMPLE ?? 0.5);
const H = 3_600_000;

if (!process.env.COINGECKO_API_KEY) {
  console.error("Backfill needs COINGECKO_API_KEY in .env (the free endpoint only serves 10 pages).");
  process.exit(1);
}
const client = new CoinGeckoClient({ apiKey: process.env.COINGECKO_API_KEY });
let calls = 0;

type Meta = Pick<PoolSnapshot, "pool" | "token" | "name" | "dex" | "createdAt" | "supply">;
const pools = new Map<string, Meta>();

function readLines(file: string): string[] {
  return existsSync(file) ? readFileSync(file, "utf8").split("\n").filter((l) => l.trim()) : [];
}

function remember(s: Meta, write: boolean) {
  if (pools.has(s.pool) || !(s.supply > 0)) return;
  const m: Meta = { pool: s.pool, token: s.token, name: s.name, dex: s.dex, createdAt: s.createdAt, supply: s.supply };
  pools.set(m.pool, m);
  if (write) appendFileSync(POOLS, JSON.stringify(m) + "\n");
}

function log(msg: string) {
  console.log(`${new Date().toISOString().slice(0, 19)}Z ${msg}`);
}

/** Deterministic sample: the same pools are chosen on every run. */
function sampled(pool: string): boolean {
  return createHash("sha1").update(pool).digest().readUInt32BE(0) / 2 ** 32 < SAMPLE;
}

async function crawl() {
  let added = 0;
  for (let page = 1; ; page++) {
    let body: unknown;
    try {
      body = await client.newPools(page);
      calls++;
    } catch (err) {
      log(`page ${page} failed: ${(err as Error).message}`);
      if (page > 1) break;
      continue;
    }
    const list = parsePools(body, Date.now());
    if (list.length === 0) break;
    const before = pools.size;
    for (const s of list) remember(s, true);
    added += pools.size - before;
    if (page % 250 === 0) log(`page ${page}: ${pools.size} pools known (+${added} this run), oldest ${new Date(list[list.length - 1]!.createdAt).toISOString()}`);
  }
  log(`crawl done: ${pools.size} pools known, ${added} new`);
}

async function histories() {
  const now = Date.now();
  const latest = new Map<string, number>(); // pool -> fetchedAt
  for (const line of readLines(HISTORY)) {
    try {
      const h = JSON.parse(line) as History;
      latest.set(h.pool, Math.max(latest.get(h.pool) ?? 0, h.fetchedAt));
    } catch {
      // half-written line
    }
  }
  const lastCp = CHECKPOINTS_H[CHECKPOINTS_H.length - 1]!;
  const firstReady = (CHECKPOINTS_H[0] + HORIZON_H) * H;
  const allReady = (lastCp + HORIZON_H) * H;

  // Due: old enough for at least the first checkpoint's outcome, and either never read,
  // or read before the last checkpoint's outcome existed while it exists now.
  const due = [...pools.values()].filter((m) => {
    if (!sampled(m.pool)) return false;
    const age = now - m.createdAt;
    if (age < firstReady) return false;
    const f = latest.get(m.pool);
    if (f === undefined) return true;
    return f - m.createdAt < allReady && age >= allReady;
  });
  log(`history: ${due.length} pools to read (sample ${SAMPLE}), ${latest.size} already read`);

  let done = 0;
  let failed = 0;
  for (const m of due) {
    try {
      const body = (await client.ohlcv(m.pool)) as { data?: { attributes?: { ohlcv_list?: unknown } } };
      calls++;
      const h: History = { ...m, fetchedAt: Date.now(), candles: cleanCandles(body.data?.attributes?.ohlcv_list) };
      appendFileSync(HISTORY, JSON.stringify(h) + "\n");
      done++;
    } catch (err) {
      failed++;
      if (failed <= 5) log(`ohlcv ${m.pool} failed: ${(err as Error).message}`);
    }
    if ((done + failed) % 500 === 0) log(`history ${done + failed}/${due.length} (${failed} failed), API calls ${calls}`);
  }
  log(`history done: ${done} read, ${failed} failed, API calls this run ${calls}`);
}

mkdirSync(DATA, { recursive: true });
for (const line of readLines(POOLS)) {
  try {
    remember(JSON.parse(line) as Meta, false);
  } catch {
    // skip
  }
}
// Pools the live collector found are added too.
for (const line of readLines(SNAPSHOTS)) {
  try {
    remember((JSON.parse(line) as { s: PoolSnapshot }).s, true);
  } catch {
    // skip
  }
}
log(`start: ${pools.size} pools known`);
if (!process.argv.includes("--history-only")) await crawl();
await histories();
