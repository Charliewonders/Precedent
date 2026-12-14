/**
 * Local API for development: GET /api/precedent?token=<mint>
 *   npm run api        then open http://localhost:8787/api/precedent?token=...
 * Loads data/corpus.json (npm run corpus) like the hosted API; falls back to data/history.jsonl. Reloads every 5 minutes.
 */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { handlePrecedent, type Deps } from "../src/api/precedent.ts";
import { handleWallet, RPC } from "../src/api/wallet.ts";
import { ACTION_HEADERS, ACTIONS_JSON, actionGet, actionPost, cardSvg } from "../src/api/actions.ts";
import type { PrecedentBody } from "../src/api/precedent.ts";
import { getMintAccount, rpc } from "../src/checks/solana.ts";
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
  if (corpus.length === 0) console.log("No data yet, so live checks have nothing to compare with. Run npm run seed first.");
}
reload();
setInterval(reload, 5 * 60_000).unref();

function depsFor(): Deps {
  return {
    tokenPools: (t) => client.tokenPools(t),
    tokenInfo: (t) => client.tokenInfo(t),
    mintAccount: (t) => getMintAccount(t, { url: rpcUrl }),
    poolCandles: (p) => client.ohlcv(p),
    corpus: () => corpus,
    now: Date.now,
  };
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify(body, null, 2));
  };
  if (url.pathname === "/api/stats") return send(200, { precedents: corpus.length, byCheckpoint: corpusStats(corpus) });
  // Blink: the Solana Action, its picture and actions.json. Origin comes from the proxy (Vite) or the request.
  const origin = `http://${req.headers["x-forwarded-host"] ?? req.headers.host ?? `localhost:${PORT}`}`;
  const sendAction = (status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", ...ACTION_HEADERS });
    res.end(JSON.stringify(body));
  };
  if (url.pathname === "/actions.json" || url.pathname === "/api/actions.json") return sendAction(200, ACTIONS_JSON);
  if (url.pathname === "/api/card") {
    res.writeHead(200, { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400", "access-control-allow-origin": "*" });
    return res.end(cardSvg(url.searchParams));
  }
  if (url.pathname === "/api/actions/precedent") {
    const token = url.searchParams.get("token");
    if (req.method === "OPTIONS") return sendAction(204, null);
    if (req.method === "POST") {
      const r = actionPost(origin, token);
      return sendAction(r.status, r.body);
    }
    if (!token) return sendAction(200, actionGet(origin, null, null));
    const r = await handlePrecedent(token, depsFor());
    return sendAction(200, r.status === 200 ? actionGet(origin, token, r.body as PrecedentBody) : actionGet(origin, null, null, (r.body as { message: string }).message));
  }
  if (url.pathname === "/api/wallet") {
    const r = await handleWallet(url.searchParams.get("address"), url.searchParams.get("cluster"), {
      tokenAccounts: (owner, programId, cluster) => rpc("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }], { url: RPC[cluster] }),
    });
    return send(r.status, r.body);
  }
  if (url.pathname !== "/api/precedent") return send(404, { error: "not_found" });
  try {
    const r = await handlePrecedent(url.searchParams.get("token"), depsFor());
    send(r.status, r.body);
  } catch (err) {
    console.error(err);
    send(500, { error: "server", message: "Something went wrong on our side." });
  }
}).listen(PORT, () => console.log(`Precedent API on http://localhost:${PORT}`));
