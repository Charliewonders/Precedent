/**
 * Refresh the home page's 100 real tokens and the corpus counts from data/corpus.json.
 *   npm run hero
 * Writes web/example/hundred.json (picked evenly from tokens checked at 1 hour old) and web/example/counts.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unpackCorpus } from "../src/engine/corpus.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const corpus = unpackCorpus(JSON.parse(readFileSync(join(root, "data", "corpus.json"), "utf8")));
const at1 = corpus.filter((p) => p.checkpointH === 1);
const step = at1.length / 100;
const hundred = Array.from({ length: 100 }, (_, i) => at1[Math.floor(i * step)]!).map((p) => ({
  name: p.name.replace(/ \/ SOL$/, ""),
  band: p.band,
  change: Number(p.change.toFixed(4)),
}));
writeFileSync(join(root, "web", "example", "hundred.json"), JSON.stringify(hundred));
const pools = new Set(corpus.map((p) => p.pool)).size;
writeFileSync(join(root, "web", "example", "counts.json"), JSON.stringify({ at1h: at1.length, pools }));
console.log(`hero: ${hundred.filter((h) => h.band === "wiped").length}/100 wiped; ${at1.length} at 1 h; ${pools} tokens`);
