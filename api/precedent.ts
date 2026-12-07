/**
 * Hosted API on Vercel: GET /api/precedent?token=<mint>
 * Same handler as scripts/dev-server.ts. The packed corpus (data/corpus.json, built by
 * `npm run corpus`) is uploaded at deploy time and never committed.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { handlePrecedent } from "../src/api/precedent.ts";
import { getMintAccount } from "../src/checks/solana.ts";
import { CoinGeckoClient } from "../src/coingecko/client.ts";
import { unpackCorpus } from "../src/engine/corpus.ts";
import type { Precedent } from "../src/engine/types.ts";

const client = new CoinGeckoClient({ apiKey: process.env.COINGECKO_API_KEY });
let corpus: Precedent[] | null = null;
function loadCorpus(): Precedent[] {
  corpus ??= unpackCorpus(JSON.parse(readFileSync(join(process.cwd(), "data", "corpus.json"), "utf8")));
  return corpus;
}

export async function GET(request: Request): Promise<Response> {
  const token = new URL(request.url).searchParams.get("token");
  try {
    const r = await handlePrecedent(token, {
      tokenPools: (t) => client.tokenPools(t),
      tokenInfo: (t) => client.tokenInfo(t),
      mintAccount: (t) => getMintAccount(t, { url: process.env.SOLANA_RPC_URL }),
      poolCandles: (p) => client.ohlcv(p),
      corpus: loadCorpus,
      now: Date.now,
    });
    // A short shared cache: the same token checked twice in a minute costs one CoinGecko call.
    return Response.json(r.body, {
      status: r.status,
      headers: { "cache-control": r.status === 200 ? "public, s-maxage=60, stale-while-revalidate=120" : "no-store" },
    });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "server", message: "Something went wrong on our side." }, { status: 500, headers: { "cache-control": "no-store" } });
  }
}
