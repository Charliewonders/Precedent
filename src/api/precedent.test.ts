import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handlePrecedent, mainPool, notATokenMessage, type Deps } from "./precedent.ts";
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
    features: { logValue: 3 + (i % 5) / 10, priceMove: 0, drawdown: 0, logVolume: 2, activeShare: 0.5, recentShare: 0.2 },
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
    poolCandles: async () => ({ data: { attributes: { ohlcv_list: [[CREATED / 1000 - 600, 1e-6, 2e-6, 1e-6, 1.5e-6, 500], [CREATED / 1000 + 300, 1.5e-6, 2e-6, 1e-6, 1.2e-6, 900]] } } }),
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
  assert.equal(b.verdict!.headline, "90% chance it is wiped out");
  assert.ok(b.verdict!.examples.some((e) => e.band === "moon"));
  assert.equal(b.verdict!.lookalikes.length, 60);
  assert.ok(b.verdict!.lookalikes.every((l) => l.name && l.band));
  assert.equal(b.verdict!.wipedMeans, "lost 90% or more, or nobody traded it for a day");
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

test("a token only traded as the quote side (like USDC) is not called poolless", async () => {
  const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const quoteOnly = {
    data: [{ ...first, relationships: { ...first.relationships, quote_token: { data: { id: `solana_${usdc}` } } } }],
  };
  const r = await handlePrecedent(usdc, deps({ tokenPools: async () => quoteOnly }));
  assert.equal(r.status, 200);
  if (r.status !== 200) return;
  assert.equal(r.body.pool, null);
  assert.match(r.body.note!, /only traded as the price of other tokens/);
  assert.doesNotMatch(r.body.note!, /no trading pool/);
});

test("main pool ignores pools where the token is only the quote side", () => {
  assert.equal(mainPool(pools, "So11111111111111111111111111111111111111112", CREATED + H), null);
  assert.equal(mainPool(pools, TOKEN, CREATED + H)!.ageH, 1);
});


test("a token with no closed price bar yet gets a note, not a verdict", async () => {
  const r = await handlePrecedent(TOKEN, deps({ poolCandles: async () => ({ data: { attributes: { ohlcv_list: [] } } }) }));
  assert.equal(r.status, 200);
  if (r.status !== 200) return;
  assert.equal(r.body.verdict, null);
  assert.match(r.body.note!, /not traded enough/);
});

test("a wallet or token account pasted instead of a token gets a clear answer", async () => {
  const wallet = { value: { owner: "11111111111111111111111111111111", data: ["", "base64"], lamports: 5 } };
  const holding = { value: { owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", data: { program: "spl-token", parsed: { type: "account", info: { mint: TOKEN } } } } };
  assert.match(notATokenMessage(wallet)!, /looks like a wallet/);
  assert.match(notATokenMessage(holding)!, new RegExp(`The token itself is ${TOKEN}`));
  assert.equal(notATokenMessage(fx("../checks/fixtures/mint-bonk.json")), null);
  assert.equal(notATokenMessage({ value: null }), null);
  const r = await handlePrecedent(TOKEN, deps({ mintAccount: async () => wallet }));
  assert.equal(r.status, 422);
  assert.equal((r.body as { error: string }).error, "not_a_token");
});
