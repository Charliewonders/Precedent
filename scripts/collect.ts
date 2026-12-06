/**
 * Precedent collector. Logs new Solana pools at birth from CoinGecko on-chain data, then
 * re-checks each one at 1 h, 6 h, 24 h, 72 h and 7 days. Output: data/snapshots.jsonl,
 * one line per snapshot: {"cp": checkpointHours (0 = first seen), "s": PoolSnapshot}.
 *
 *   npm run collect              run until stopped (Ctrl+C)
 *   npm run collect -- --once    one cycle, then exit (for a scheduled job)
 *
 * Reads COINGECKO_API_KEY from .env if present. The key is never printed.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CoinGeckoClient } from "../src/coingecko/client.ts";
import { chunk, dueCheckpoints, finished, type Tracked } from "../src/coingecko/schedule.ts";
import { parsePools } from "../src/engine/parse.ts";
import type { PoolSnapshot } from "../src/engine/types.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(root, "data", "snapshots.jsonl");
const POLL_MS = Number(process.env.POLL_MINUTES ?? 3) * 60_000;
const once = process.argv.includes("--once");

const client = new CoinGeckoClient({ apiKey: process.env.COINGECKO_API_KEY });
const tracked = new Map<string, Tracked>();
let written = 0;

function load() {
  if (!existsSync(FILE)) return;
  for (const line of readFileSync(FILE, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const { cp, s } = JSON.parse(line) as { cp: number; s: PoolSnapshot };
      const t = tracked.get(s.pool) ?? { pool: s.pool, createdAt: s.createdAt, done: [] };
      if (cp > 0 && !t.done.includes(cp)) t.done.push(cp);
      tracked.set(s.pool, t);
    } catch {
      // A half-written last line after a crash: skip it.
    }
  }
}

function save(cp: number, s: PoolSnapshot) {
  appendFileSync(FILE, JSON.stringify({ cp, s }) + "\n");
  written++;
}

async function discover(): Promise<number> {
  let added = 0;
  for (let page = 1; page <= client.maxPages; page++) {
    let body: unknown;
    try {
      body = await client.newPools(page);
    } catch (err) {
      log(`new_pools page ${page} failed: ${(err as Error).message}`);
      break;
    }
    const pools = parsePools(body, Date.now());
    if (pools.length === 0) break;
    let fresh = 0;
    for (const s of pools) {
      if (tracked.has(s.pool)) continue;
      tracked.set(s.pool, { pool: s.pool, createdAt: s.createdAt, done: [] });
      save(0, s);
      fresh++;
    }
    added += fresh;
    // Pages are newest first: a page with nothing new means we have caught up.
    if (fresh === 0) break;
  }
  return added;
}

async function recheck(): Promise<number> {
  const now = Date.now();
  const due = new Map<string, number>(); // pool -> checkpoint
  for (const t of tracked.values()) {
    const cps = dueCheckpoints(t, now);
    if (cps.length) due.set(t.pool, cps[cps.length - 1]!);
  }
  let got = 0;
  for (const batch of chunk([...due.keys()], 30)) {
    try {
      const snaps = parsePools(await client.pools(batch), Date.now());
      for (const s of snaps) {
        const cp = due.get(s.pool);
        const t = tracked.get(s.pool);
        if (cp === undefined || !t) continue;
        save(cp, s);
        t.done.push(cp);
        got++;
      }
    } catch (err) {
      log(`pools/multi failed: ${(err as Error).message}`);
    }
  }
  for (const [pool, t] of tracked) if (finished(t, now)) tracked.delete(pool);
  return got;
}

function log(msg: string) {
  console.log(`${new Date().toISOString().slice(0, 19)}Z ${msg}`);
}

async function cycle() {
  const added = await discover();
  const rechecked = await recheck();
  log(`new ${added}, rechecked ${rechecked}, tracking ${tracked.size}, lines written ${written}`);
}

mkdirSync(dirname(FILE), { recursive: true });
load();
log(`start: ${client.hasKey ? "CoinGecko API key" : "public endpoint (no key)"}, ${tracked.size} pools in progress`);
await cycle();
if (!once) {
  for (;;) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    await cycle();
  }
}
