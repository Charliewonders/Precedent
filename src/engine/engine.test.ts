import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ageHours, parsePool, parsePools } from "./parse.ts";
import { features, fitsCheckpoint, nearestCheckpoint } from "./features.ts";
import { band, precedentsFor } from "./outcome.ts";
import { findLookalikes } from "./match.ts";
import { MIN_LOOKALIKES, summarize } from "./summary.ts";
import type { Band, Features, PoolSnapshot, Precedent } from "./types.ts";

const H = 3_600_000;
const T0 = Date.parse("2026-12-01T00:00:00Z");

function snap(over: Partial<PoolSnapshot> = {}): PoolSnapshot {
  return {
    pool: "P1",
    token: "T1",
    name: "TEST / SOL",
    dex: "raydium",
    createdAt: T0,
    observedAt: T0 + 6 * H,
    priceUsd: 1,
    liquidityUsd: 10_000,
    fdvUsd: 50_000,
    volumeH1: 2_000,
    volumeH24: 20_000,
    buysH1: 30,
    sellsH1: 10,
    tradersH24: 200,
    priceChangeH1: 5,
    priceChangeH24: 40,
    ...over,
  };
}

const F: Features = {
  logLiquidity: 4,
  turnover: 0.3,
  buyShare: 0.6,
  logTraders: 2,
  priceMove: 0.1,
  fdvToLiquidity: 0.7,
};

function prec(pool: string, b: Band, f: Partial<Features> = {}, checkpointH = 6): Precedent {
  return { pool, name: pool, checkpointH, features: { ...F, ...f }, change: 0, band: b, horizonH: 72 };
}

// parse

test("parses real CoinGecko new_pools data", () => {
  const body = JSON.parse(readFileSync(new URL("./fixtures/new_pools.json", import.meta.url), "utf8"));
  const observed = Date.parse("2026-12-06T18:30:00Z");
  const pools = parsePools(body, observed);
  assert.equal(pools.length, 3);
  for (const p of pools) {
    assert.ok(p.pool.length > 30 && !p.pool.startsWith("solana_"));
    assert.ok(p.token.length > 30 && !p.token.startsWith("solana_"));
    assert.ok(p.priceUsd > 0 && Number.isFinite(p.liquidityUsd) && p.fdvUsd > 0);
    assert.ok(ageHours(p) > 0 && ageHours(p) < 2);
  }
});

test("rejects pools missing price, date or token, and future pools", () => {
  const good = {
    id: "solana_POOL",
    attributes: { base_token_price_usd: "0.5", reserve_in_usd: "1000", pool_created_at: "2026-12-01T00:00:00Z" },
    relationships: { base_token: { data: { id: "solana_TOKEN" } } },
  };
  assert.ok(parsePool(good, T0 + H));
  assert.equal(parsePool({ ...good, attributes: { ...good.attributes, base_token_price_usd: null } }, T0 + H), null);
  assert.equal(parsePool({ ...good, attributes: { ...good.attributes, pool_created_at: "nope" } }, T0 + H), null);
  assert.equal(parsePool({ ...good, relationships: {} }, T0 + H), null);
  assert.equal(parsePool(good, T0 - H), null);
  assert.equal(parsePool(null, T0), null);
  assert.deepEqual(parsePools({ data: "x" }, T0), []);
});

test("missing FDV falls back to market cap, then liquidity", () => {
  const base = {
    id: "solana_POOL",
    attributes: { base_token_price_usd: "1", reserve_in_usd: "800", pool_created_at: "2026-12-01T00:00:00Z", fdv_usd: null, market_cap_usd: "900" },
    relationships: { base_token: { data: { id: "solana_T" } } },
  };
  assert.equal(parsePool(base, T0 + H)!.fdvUsd, 900);
  assert.equal(parsePool({ ...base, attributes: { ...base.attributes, market_cap_usd: null } }, T0 + H)!.fdvUsd, 800);
});

// features

test("nearest checkpoint uses a log scale", () => {
  assert.equal(nearestCheckpoint(0.1), 1);
  assert.equal(nearestCheckpoint(2), 1);
  assert.equal(nearestCheckpoint(3), 6);
  assert.equal(nearestCheckpoint(12), 6);
  assert.equal(nearestCheckpoint(13), 24);
  assert.equal(nearestCheckpoint(500), 72);
  assert.ok(fitsCheckpoint(5, 6) && !fitsCheckpoint(10, 6));
});

test("features are finite even for empty, drained pools", () => {
  const f = features(snap({ liquidityUsd: 0, fdvUsd: 0, volumeH24: 0, buysH1: 0, sellsH1: 0, tradersH24: 0, priceChangeH24: -100 }));
  for (const v of Object.values(f)) assert.ok(Number.isFinite(v));
  assert.equal(f.buyShare, 0.5);
  const g = features(snap());
  assert.equal(g.logLiquidity, 4);
  assert.equal(g.buyShare, 0.75);
});

// outcome

test("bands follow the thresholds, and drained pools count as wiped out", () => {
  assert.equal(band(-0.95, 10_000), "wiped");
  assert.equal(band(0.2, 100), "wiped");
  assert.equal(band(-0.6, 10_000), "lost");
  assert.equal(band(0, 10_000), "held");
  assert.equal(band(1.5, 10_000), "doubled");
  assert.equal(band(4, 10_000), "moon");
});

test("precedents use the snapshot nearest each checkpoint and the latest later outcome", () => {
  const snaps = [
    snap({ observedAt: T0 + 1 * H, priceUsd: 1 }),
    snap({ observedAt: T0 + 6 * H, priceUsd: 2 }),
    snap({ observedAt: T0 + 30 * H, priceUsd: 0.5 }),
    snap({ observedAt: T0 + 80 * H, priceUsd: 0.1, liquidityUsd: 300 }),
  ];
  const ps = precedentsFor(snaps, [1, 6, 24, 72]);
  const byC = Object.fromEntries(ps.map((p) => [p.checkpointH, p]));
  assert.ok(Math.abs(byC[1]!.change - -0.9) < 1e-9);
  assert.equal(byC[6]!.band, "wiped"); // pool drained
  assert.equal(byC[6]!.horizonH, 74);
  assert.ok(byC[24]); // 30 h fits the 24 h checkpoint, outcome 50 h later
  assert.equal(byC[72], undefined); // no outcome 24 h after 80 h
  assert.deepEqual(precedentsFor([snaps[0]!], [1]), []);
});

// match

test("finds the closest lookalikes at the same checkpoint and skips the query pool", () => {
  const corpus: Precedent[] = [
    prec("near", "wiped", { logLiquidity: 4.01 }),
    prec("far", "moon", { logLiquidity: 6, priceMove: 1 }),
    prec("mid", "held", { logLiquidity: 4.5 }),
    prec("self", "held"),
    prec("other-age", "wiped", {}, 24),
  ];
  const got = findLookalikes(F, 6, corpus, { k: 3, excludePool: "self" });
  assert.deepEqual(got.map((l) => l.precedent.pool), ["near", "mid", "far"]);
  assert.ok(got[0]!.distance < got[1]!.distance);
  assert.deepEqual(findLookalikes(F, 1, corpus), []);
});

// summary

test("refuses to guess with too few lookalikes", () => {
  const list = Array.from({ length: MIN_LOOKALIKES - 1 }, (_, i) => ({ precedent: prec(`p${i}`, "wiped"), distance: 0.5 }));
  const s = summarize(list, 6);
  assert.equal(s.confidence, "none");
  assert.match(s.detail, /will not guess/);
});

test("writes the plain-words verdict with shares and examples", () => {
  const bands: Band[] = [...Array(70).fill("wiped"), ...Array(20).fill("lost"), ...Array(6).fill("held"), ...Array(2).fill("doubled"), ...Array(2).fill("moon")];
  const list = bands.map((b, i) => ({ precedent: prec(`p${i}`, b), distance: 0.5 + i / 100 }));
  const s = summarize(list, 6);
  assert.equal(s.confidence, "good");
  assert.equal(s.headline, "70% wiped out");
  assert.equal(
    s.detail,
    "Of 100 Solana tokens that looked like this at 6 hours old, 70% wiped out (lost 90% or more, or the pool was drained) within 3 days. 2 of 100 went up 5 times or more.",
  );
  assert.equal(s.bands.reduce((a, b) => a + b.count, 0), 100);
  assert.equal(s.examples.length, 3);
  assert.equal(s.examples[0]!.precedent.band, "wiped");
  assert.equal(s.examples[1]!.precedent.band, "moon");
  assert.ok(!/—|buy|sell|safe/i.test(s.detail));
});

test("loose matches lower confidence", () => {
  const list = Array.from({ length: 80 }, (_, i) => ({ precedent: prec(`p${i}`, "held"), distance: 4 }));
  assert.equal(summarize(list, 24).confidence, "low");
});

test("ages read naturally from hours to years", async () => {
  const { agePhrase } = await import("./summary.ts");
  assert.equal(agePhrase(1), "1 hour");
  assert.equal(agePhrase(30), "30 hours");
  assert.equal(agePhrase(24 * 30), "30 days");
  assert.equal(agePhrase(24 * 220), "about 7 months");
  assert.equal(agePhrase(34354), "about 3 years");
});
