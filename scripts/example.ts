/**
 * Turn the saved real check (docs/sample-result.json + docs/sample-detail.json) into the app's
 * saved example, in the exact shape the live API returns. Also copies the 100 real hero tokens.
 *   npm run example
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LookalikeOut, PrecedentBody } from "../src/api/precedent.ts";
import { replay, WIPED_MEANS } from "../src/engine/outcome.ts";
import type { Band } from "../src/engine/types.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f: string) => JSON.parse(readFileSync(join(root, "docs", f), "utf8"));
const sample = read("sample-result.json");
const detail = read("sample-detail.json") as {
  items: Array<{ pool: string; name: string; band: Band; change: number; lastTradeH: number; ratio: number[] }>;
};
const L = { wiped: "w", lost: "l", held: "h", doubled: "d", moon: "m", stopped: "s" } as const;

const lookalikes: LookalikeOut[] = detail.items.map((i) => ({
  pool: i.pool,
  name: i.name,
  band: i.band,
  change: i.change,
  lastTradeH: i.lastTradeH,
  ratio: i.ratio,
  replay: replay(i.ratio, i.lastTradeH, i.band).map((s) => L[s]).join(""),
}));
const stopped = lookalikes.filter((l) => (l.lastTradeH ?? 48) < 47).length;
const v = sample.result.verdict;
const body: PrecedentBody = {
  ...sample.result,
  verdict: {
    ...v,
    stopped,
    detail: `We found the 60 Solana tokens that looked most like this one at 1 hour old. Within 2 days, ${v.bands[0].count} were wiped out and ${stopped} stopped trading completely. None went up 5 times or more.`,
    wipedMeans: WIPED_MEANS,
    lookalikes,
  },
};
writeFileSync(join(root, "web", "example", "elsa.json"), JSON.stringify({ savedAt: sample.savedAt, body }));
const hundred = readFileSync(join(root, "docs", "sample-hundred.js"), "utf8").replace(/^window\.HUNDRED = /, "").replace(/;\s*$/, "");
writeFileSync(join(root, "web", "example", "hundred.json"), hundred);
console.log("example: Elsa,", lookalikes.length, "lookalikes,", stopped, "stopped; hundred:", JSON.parse(hundred).length);
