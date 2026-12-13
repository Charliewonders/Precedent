/**
 * Backtest on the collected history: older pools train, newer pools test (no peeking).
 *   npm run backtest
 * Prints a table and writes data/backtest.json for the method page.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { backtest } from "../src/engine/backtest.ts";
import { PRIOR } from "../src/engine/summary.ts";
import { CHECKPOINTS_H } from "../src/engine/features.ts";
import { precedentsFromHistory } from "../src/engine/outcome.ts";
import { BANDS, type History, type Precedent } from "../src/engine/types.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(root, "data", "history.jsonl");
if (!existsSync(FILE)) {
  console.error("No data/history.jsonl yet. Run npm run backfill first.");
  process.exit(1);
}

const latest = new Map<string, History>();
for (const line of readFileSync(FILE, "utf8").split("\n")) {
  if (!line.trim()) continue;
  try {
    const h = JSON.parse(line) as History;
    const prev = latest.get(h.pool);
    if (!prev || prev.fetchedAt < h.fetchedAt) latest.set(h.pool, h);
  } catch {
    // skip
  }
}
const hist = [...latest.values()].sort((a, b) => a.createdAt - b.createdAt);
const split = hist[Math.floor(hist.length * 0.7)]?.createdAt ?? 0;
const train: Precedent[] = [];
const test: Precedent[] = [];
for (const h of hist) (h.createdAt < split ? train : test).push(...precedentsFromHistory(h, CHECKPOINTS_H));

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
console.log(`pools ${hist.length}, train precedents ${train.length}, test precedents ${test.length}, split at ${new Date(split).toISOString()}`);
for (const cp of CHECKPOINTS_H) {
  const all = [...train, ...test].filter((p) => p.checkpointH === cp);
  if (!all.length) continue;
  console.log(`  ${cp} h: ${all.length} precedents; ` + BANDS.map((b) => `${b} ${pct(all.filter((p) => p.band === b).length / all.length)}`).join(", "));
}
const rows = backtest(train, test, CHECKPOINTS_H, { prior: PRIOR });
for (const r of rows) {
  console.log(`\nCheckpoint ${r.checkpointH} h: tested ${r.tested}, base rate wiped ${pct(r.baseRate)}`);
  console.log(`  Brier lookalikes ${r.brierLookalike.toFixed(4)} vs base rate ${r.brierBase.toFixed(4)}: skill ${pct(r.skill)}`);
  for (const c of r.calibration) console.log(`  said ${pct(c.from)}-${pct(c.to)}: ${c.count} tokens, predicted ${pct(c.predicted)}, actually ${pct(c.actual)}`);
}
writeFileSync(join(root, "data", "backtest.json"), JSON.stringify({ at: new Date().toISOString(), pools: hist.length, rows }, null, 2));
