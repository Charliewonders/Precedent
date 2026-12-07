/**
 * Readability check for docs/copy.json: Flesch-Kincaid grade per string and overall.
 *   npm run readability
 * Fails (exit 1) if the whole deck is above grade 8, or a string uses a banned word or character.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const deck = JSON.parse(readFileSync(join(root, "docs", "copy.json"), "utf8")) as { strings: Record<string, string> };

// Numbers, money and percentages read as one short word.
const words = (t: string) => t.replace(/[$%,]/g, "").match(/[A-Za-z0-9']+/g) ?? [];
const sentences = (t: string) => Math.max(1, (t.match(/[.!?](\s|$)/g) ?? []).length);
function syllables(w: string): number {
  if (/^\d/.test(w)) return 1;
  const s = w.toLowerCase().replace(/'s$/, "").replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  return Math.max(1, (s.match(/[aeiouy]{1,2}/g) ?? []).length);
}
const grade = (w: number, s: number, syl: number) => 0.39 * (w / s) + 11.8 * (syl / w) - 15.59;

const BANNED = [/—/, /\brug\b/i, /\bape\b/i, /\bdegen\b/i, /\bmoon\b/i, /\p{Extended_Pictographic}/u];
let W = 0;
let S = 0;
let Y = 0;
let bad = 0;
const rows: Array<[string, number, number]> = [];
for (const [key, text] of Object.entries(deck.strings)) {
  const ws = words(text);
  const s = sentences(text);
  const y = ws.reduce((a, w) => a + syllables(w), 0);
  W += ws.length;
  S += s;
  Y += y;
  rows.push([key, ws.length, ws.length >= 6 ? grade(ws.length, s, y) : NaN]);
  for (const b of BANNED) if (b.test(text)) {
    console.log(`BANNED ${b} in ${key}`);
    bad++;
  }
}
for (const [k, n, g] of rows.filter((r) => !Number.isNaN(r[2])).sort((a, b) => b[2] - a[2]).slice(0, 8)) {
  console.log(`  grade ${g.toFixed(1).padStart(5)}  ${String(n).padStart(3)} words  ${k}`);
}
const overall = grade(W, S, Y);
console.log(`Whole deck: ${Object.keys(deck.strings).length} strings, ${W} words, grade ${overall.toFixed(1)} (target 8 or lower)`);
if (overall > 8 || bad) process.exit(1);
