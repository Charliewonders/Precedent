/**
 * Local API for development: GET /api/precedent?token=<mint>
 *   npm run api        then open http://localhost:8787/api/precedent?token=...
 * Loads data/corpus.json (npm run corpus) like the hosted API; falls back to data/history.jsonl. Reloads every 5 minutes.
 */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { handlePrecedent } from "../src/api/precedent.ts";
import { getMintAccount } from "../src/checks/solana.ts";
import { CoinGeckoClient } from "../src/coingecko/client.ts";
import { buildCorpus, corpusStats, unpackCorpus } from "../src/engine/corpus.ts";
import type { Precedent } from "../src/engine/types.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(root, "data", "history.jsonl");
const PACKED = join(root, "data", "corpus.json");
const PORT = Number(process.env.PORT ?? 8787);
// A separate client so the API is not stuck behind the collector's queue.
const client = new CoinGeckoClient({ apiKey: process.env.COINGECKO_API_KEY });
const rpcUrl = process.env.SOLANA_RPC_URL;

let corpus: Precedent[] = [];
function reload() {
  corpus = existsSync(PACKED)
    ? unpackCorpus(JSON.parse(readFileSync(PACKED, "utf8")))
    : existsSync(FILE)
      ? buildCorpus(readFileSync(FILE, "utf8").split("\n"))
      : [];
  console.log(`corpus: ${corpus.length} precedents`, corpusStats(corpus));
}
reload();
setInterval(reload, 5 * 60_000).unref();

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify(body, null, 2));
  };
  if (url.pathname === "/api/stats") return send(200, { precedents: corpus.length, byCheckpoint: corpusStats(corpus) });
  if (url.pathname !== "/api/precedent") return send(404, { error: "not_found" });
  try {
    const r = await handlePrecedent(url.searchParams.get("token"), {
      tokenPools: (t) => client.tokenPools(t),
      tokenInfo: (t) => client.tokenInfo(t),
      mintAccount: (t) => getMintAccount(t, { url: rpcUrl }),
      poolCandles: (p) => client.ohlcv(p),
      corpus: () => corpus,
      now: Date.now,
    });
    send(r.status, r.body);
  } catch (err) {
    console.error(err);
    send(500, { error: "server", message: "Something went wrong on our side." });
  }
}).listen(PORT, () => console.log(`Precedent API on http://localhost:${PORT}`));
