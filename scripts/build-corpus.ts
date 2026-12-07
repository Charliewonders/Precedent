/**
 * Build the compact corpus the hosted API loads: data/corpus.json (gitignored, uploaded only at deploy).
 *   npm run corpus
 * Each precedent keeps its features, outcome and hourly path; raw candles stay out.
 */
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCorpus, corpusStats, packCorpus } from "../src/engine/corpus.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const t0 = Date.now();
const corpus = buildCorpus(readFileSync(join(root, "data", "history.jsonl"), "utf8").split("\n"));
const out = join(root, "data", "corpus.json");
writeFileSync(out, JSON.stringify({ builtAt: new Date().toISOString(), ...packCorpus(corpus) }));
console.log(JSON.stringify(corpusStats(corpus)), `${(statSync(out).size / 1e6).toFixed(1)} MB`, `${Date.now() - t0} ms`);
