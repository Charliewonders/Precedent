import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handlePrecedent, mainPool, type Deps } from "./precedent.ts";
import { buildCorpus, corpusStats } from "../engine/corpus.ts";
import { CoinGeckoError } from "../coingecko/client.ts";
import type { Precedent } from "../engine/types.ts";

const fx = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const pools = fx("../engine/fixtures/new_pools.json");
const first = pools.data[0];
const TOKEN: string = first.relationships.base_token.data.id.replace("solana_", "");
const CREATED = Date.parse(first.attributes.pool_created_at);
const H = 3_600_000;

function corpusAt(cp: number, n: number): Precedent[] {
  return Array.from({ length: n }, (_, i) => ({
    pool: `past${i}`,
    name: `PAST${i} / SOL`,
    checkpointH: cp,
    features: { logLiquidity: 3 + (i % 5) / 10, turnover: 0.1, buyShare: 0.5, logTraders: 1, priceMove: 0, fdvToLiquidity: 0.4 },
    change: i % 10 === 0 ? 6 : -0.97,
    band: i % 10 === 0 ? "moon" : "wiped",
    horizonH: 160,
  }));
}

function deps(over: Partial<Deps> = {}): Deps {
  return {
    tokenPools: async () => pools,
    tokenInfo: async () => fx("../checks/fixtures/info-newpump.json"),
    mintAccount: async () => fx("../checks/fixtures/mint-bonk.json"),
    corpus: () => corpusAt(1, 60),
    now: () => CREATED + 0.8 * H,
    ...over,
  };
}

const fail = (err: unknown) => async () => {
  throw err;
};

test("rejects addresses that are not Solana addresses", async () => {
  assert.equal((await handlePrecedent("not-a-token", deps())).status, 400);
  assert.equal((await handlePrecedent(null, deps())).status, 400);
});

test("returns verdict, checks and attribution for a young token", async () => {
  const r = await handlePrecedent(TOKEN, deps());
  assert.equal(r.status, 200);
  if (r.status !== 200) return;
  const b = r.body;
  assert.equal(b.pool?.address, first.attributes.address);
  assert.equal(b.verdict!.checkpointH, 1);
  assert.equal(b.verdict!.count, 60);
  assert.equal(b.verdict!.headline, "90% wiped out");
  assert.ok(b.verdict!.examples.some((e) => e.band === "moon"));
  assert.equal(b.attribution.text, "Data by CoinGecko API");
  assert.equal(b.checks[0]!.level, "danger"); // creator holds most, sorted first
  assert.equal(b.note, null);
});

test("old tokens get checks and an honest note instead of a verdict", async () => {
  const r = await handlePrecedent(TOKEN, deps({ now: () => CREATED + 30 * 24 * H }));
  assert.equal(r.status, 200);
  if (r.status !== 200) return;
  assert.equal(r.body.verdict, null);
  assert.match(r.body.note!, /30 days old/);
  assert.ok(r.body.checks.length > 0);
});

test("still answers when Solana or token info fail", async () => {
  const r = await handlePrecedent(TOKEN, deps({ mintAccount: fail(new Error("429")), tokenInfo: fail(new Error("down")) }));
  assert.equal(r.status, 200);
  if (r.status !== 200) return;
  assert.equal(r.body.checks[0]!.title, "Solana did not answer");
  assert.ok(r.body.verdict);
});

test("not found and upstream errors", async () => {
  const nf = new CoinGeckoError(404, "nope");
  assert.equal((await handlePrecedent(TOKEN, deps({ tokenPools: fail(nf), tokenInfo: fail(nf) }))).status, 404);
  const down = new CoinGeckoError(503, "down");
  assert.equal((await handlePrecedent(TOKEN, deps({ tokenPools: fail(down), tokenInfo: fail(down) }))).status, 502);
});

test("no pool for the token gives a note, not a crash", async () => {
  const r = await handlePrecedent(TOKEN, deps({ tokenPools: async () => ({ data: [] }) }));
  assert.equal(r.status, 200);
  if (r.status !== 200) return;
  assert.equal(r.body.pool, null);
  assert.match(r.body.note!, /no trading pool/);
});

test("main pool ignores pools where the token is only the quote side", () => {
  assert.equal(mainPool(pools, "So11111111111111111111111111111111111111112", CREATED + H), null);
  assert.equal(mainPool(pools, TOKEN, CREATED + H)!.ageH, 1);
});

test("corpus is built from collector lines and skips junk", () => {
  const snap = (observedAt: number, priceUsd: number) =>
    JSON.stringify({
      cp: 0,
      s: {
        pool: "P", token: "T", name: "P / SOL", dex: "d", createdAt: 0, observedAt, priceUsd,
        liquidityUsd: 5000, fdvUsd: 9000, volumeH1: 1, volumeH24: 10, buysH1: 1, sellsH1: 1, tradersH24: 3,
        priceChangeH1: 0, priceChangeH24: 0,
      },
    });
  const corpus = buildCorpus([snap(H, 1), "{broken", "", snap(6 * H, 2), snap(80 * H, 0.05)]);
  const stats = corpusStats(corpus);
  assert.equal(stats[1], 1);
  assert.equal(stats[6], 1);
  assert.equal(corpus.find((p) => p.checkpointH === 1)!.band, "wiped");
});
