/** Shared by the hosted functions (files starting with _ are not functions on Vercel). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Deps } from "../src/api/precedent.ts";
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

export function deps(): Deps {
  return {
    tokenPools: (t) => client.tokenPools(t),
    tokenInfo: (t) => client.tokenInfo(t),
    mintAccount: (t) => getMintAccount(t, { url: process.env.SOLANA_RPC_URL }),
    poolCandles: (p) => client.ohlcv(p),
    corpus: loadCorpus,
    now: Date.now,
  };
}

/** The site's own address, for links in the Blink. */
export function originOf(request: Request): string {
  const u = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? u.host;
  const proto = request.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
  return `${proto}://${host}`;
}
