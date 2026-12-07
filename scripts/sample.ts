/**
 * Save one real verdict (with example price paths) for the style page and tests.
 *   npm run sample                 picks a live token 1 to 4 hours old
 *   npm run sample -- <mint>       uses that token
 * Writes docs/sample-result.json and docs/sample-result.js. Every value comes from CoinGecko and Solana; nothing is invented.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { handlePrecedent } from "../src/api/precedent.ts";
import { getMintAccount } from "../src/checks/solana.ts";
import { CoinGeckoClient } from "../src/coingecko/client.ts";
import { buildCorpus, corpusStats } from "../src/engine/corpus.ts";
import { parsePools } from "../src/engine/parse.ts";
import type { History } from "../src/engine/types.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const client = new CoinGeckoClient({ apiKey: process.env.COINGECKO_API_KEY });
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

let token: string | undefined = process.argv[2];
if (!token) {
  for (let page = 20; page <= 300 && !token; page += 5) {
    const pools = parsePools(await client.newPools(page), Date.now());
    const ok = pools.find((p) => {
      const h = (Date.now() - p.createdAt) / 3_600_000;
      return h > 1 && h < 4 && p.liquidityUsd > 3_000 && p.volumeH24 > 2_000;
    });
    token = ok?.token;
  }
}
if (!token) throw new Error("No live token 1 to 4 hours old with real trading found. Pass one.");

const r = await handlePrecedent(token, {
  tokenPools: (t) => client.tokenPools(t),
  tokenInfo: (t) => client.tokenInfo(t),
  mintAccount: (t) => getMintAccount(t, { url: process.env.SOLANA_RPC_URL }),
  poolCandles: (p) => client.ohlcv(p),
  corpus: () => corpus,
  now: Date.now,
});
if (r.status !== 200) throw new Error(JSON.stringify(r.body));

// Price paths of the examples, from their stored history (first 3 days).
const paths: Record<string, Array<[number, number]>> = {};
for (const e of r.body.verdict?.examples ?? []) {
  const h = histories.get(e.pool);
  if (h) paths[e.pool] = h.candles.filter((c) => c[0] * 1000 - h.createdAt < 72 * 3_600_000).map((c) => [c[0], c[4]]);
}
const out = { savedAt: new Date().toISOString(), corpus: corpusStats(corpus), result: r.body, paths };
writeFileSync(join(root, "docs", "sample-result.json"), JSON.stringify(out, null, 1));
// Same data as a plain script, so docs/screens.html and docs/style.html open straight from disk.
writeFileSync(join(root, "docs", "sample-result.js"), `window.SAMPLE = ${JSON.stringify(out)};
`);
console.log(r.body.token.name, r.body.pool?.ageH.toFixed(1) + " h", r.body.verdict?.detail ?? r.body.note);
