import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ageHours, parsePool, parsePools } from "./parse.ts";
import { BAR_MS, cleanCandles, featuresAt, nearestCheckpoint } from "./features.ts";
import { band, outcomeAfter, pathAfter, precedentsFromHistory, replay } from "./outcome.ts";
import { buildCorpus, corpusStats, packCorpus, unpackCorpus } from "./corpus.ts";
import { findLookalikes } from "./match.ts";
import { agePhrase, MIN_LOOKALIKES, summarize } from "./summary.ts";
import type { Band, Candle, Features, History, Precedent } from "./types.ts";

const H = 3_600_000;
const T0 = Date.parse("2026-12-01T00:00:00Z"); // on a 15-minute boundary

/** A bar starting `minutes` after T0. */
const bar = (minutes: number, close: number, volume = 100, high = close): Candle => [
  (T0 + minutes * 60_000) / 1000,
  close,
  high,
  close,
  close,
  volume,
];

const F: Features = { logValue: 4, priceMove: 0.1, drawdown: -0.1, logVolume: 3, activeShare: 0.5, recentShare: 0.3 };

function prec(pool: string, b: Band, f: Partial<Features> = {}, checkpointH = 6): Precedent {
  return { pool, name: pool, checkpointH, features: { ...F, ...f }, change: 0, band: b, horizonH: 48 };
}

// parse

test("parses real CoinGecko new_pools data, with supply", () => {
  const body = JSON.parse(readFileSync(new URL("./fixtures/new_pools.json", import.meta.url), "utf8"));
  const observed = Date.parse("2026-12-06T18:30:00Z");
  const pools = parsePools(body, observed);
  assert.equal(pools.length, 3);
  for (const p of pools) {
    assert.ok(p.pool.length > 30 && !p.pool.startsWith("solana_"));
    assert.ok(p.token.length > 30 && !p.token.startsWith("solana_"));
    assert.ok(p.priceUsd > 0 && p.fdvUsd > 0 && p.supply > 0);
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
  assert.ok(Number.isNaN(parsePool(good, T0 + H)!.supply)); // no FDV: supply unknown
  assert.equal(parsePool({ ...good, attributes: { ...good.attributes, base_token_price_usd: null } }, T0 + H), null);
  assert.equal(parsePool({ ...good, attributes: { ...good.attributes, pool_created_at: "nope" } }, T0 + H), null);
  assert.equal(parsePool({ ...good, relationships: {} }, T0 + H), null);
  assert.equal(parsePool(good, T0 - H), null);
  assert.equal(parsePool(null, T0), null);
  assert.deepEqual(parsePools({ data: "x" }, T0), []);
});

// features

test("nearest checkpoint uses a log scale", () => {
  assert.equal(nearestCheckpoint(0.1), 1);
  assert.equal(nearestCheckpoint(2), 1);
  assert.equal(nearestCheckpoint(3), 6);
  assert.equal(nearestCheckpoint(12), 6);
  assert.equal(nearestCheckpoint(13), 24);
  assert.equal(nearestCheckpoint(500), 24);
});

test("cleanCandles sorts, de-duplicates and drops broken bars", () => {
  const c = cleanCandles([bar(30, 2), bar(0, 1), bar(0, 1), [1, 2], ["x", 1, 1, 1, 1, 1], [5, 1, 1, 1, 0, 1]]);
  assert.deepEqual(c.map((x) => x[4]), [1, 2]);
  assert.deepEqual(cleanCandles(null), []);
});

test("features use only bars closed by the moment", () => {
  const candles = [bar(0, 1, 1000), bar(15, 2, 1000, 3), bar(30, 1.5, 0), bar(45, 4, 2000)];
  const f = featuresAt(candles, T0, T0 + H, 1_000_000)!;
  assert.equal(f.logValue, Math.log10(4_000_000));
  assert.equal(f.priceMove, Math.log10(4));
  assert.equal(f.drawdown, 0); // closed at the high
  assert.equal(f.logVolume, Math.log10(4001));
  assert.equal(f.activeShare, 1);
  assert.equal(f.recentShare, 0.5); // last quarter (45-60 min) had 2000 of 4000
  const early = featuresAt(candles, T0, T0 + 20 * 60_000, 1_000_000)!; // only the first bar had closed
  assert.equal(early.priceMove, 0);
  assert.equal(featuresAt(candles, T0, T0 + 10 * 60_000, 1_000_000), null); // nothing closed yet
  assert.equal(featuresAt(candles, T0, T0 + H, NaN), null); // supply unknown
});

// outcome

test("bands follow the thresholds; abandoned tokens count as wiped out", () => {
  assert.equal(band(-0.95, false), "wiped");
  assert.equal(band(0.2, true), "wiped");
  assert.equal(band(-0.6, false), "lost");
  assert.equal(band(0, false), "held");
  assert.equal(band(1.5, false), "doubled");
  assert.equal(band(4, false), "moon");
});

test("outcome waits for the window to finish and detects abandonment", () => {
  const traded = [bar(0, 1), bar(60, 1), ...Array.from({ length: 8 }, (_, i) => bar(60 * (6 + i * 6), 3))];
  const o = outcomeAfter(traded, T0 + H, 48, T0 + 60 * H)!;
  assert.ok(Math.abs(o.change - 2) < 1e-9);
  assert.equal(o.band, "doubled");
  assert.equal(outcomeAfter(traded, T0 + H, 48, T0 + 40 * H), null); // window not over yet
  const deadEarly = [bar(0, 1), bar(30, 2)]; // traded 45 minutes then nothing
  assert.equal(outcomeAfter(deadEarly, T0 + H, 48, T0 + 100 * H)!.band, "wiped");
});

test("precedents from history, one per checkpoint with a known outcome", () => {
  const candles = Array.from({ length: 4 * 80 }, (_, i) => bar(i * 15, 1 + i / 100));
  const h: History = { pool: "P", token: "T", name: "P / SOL", dex: "d", createdAt: T0, supply: 1e9, fetchedAt: T0 + 80 * H, candles };
  const ps = precedentsFromHistory(h, [1, 6, 24]);
  assert.deepEqual(ps.map((p) => p.checkpointH), [1, 6, 24]);
  assert.ok(ps.every((p) => p.horizonH === 48 && (p.band === "held" || p.band === "doubled")));
  assert.deepEqual(precedentsFromHistory({ ...h, fetchedAt: T0 + 40 * H }, [1, 6, 24]), []); // too early
});

test("corpus keeps the latest read of each pool and skips junk", () => {
  const candles = Array.from({ length: 4 * 60 }, (_, i) => bar(i * 15, 1));
  const h: History = { pool: "P", token: "T", name: "P", dex: "d", createdAt: T0, supply: 1e9, fetchedAt: T0 + 30 * H, candles };
  const later = { ...h, fetchedAt: T0 + 60 * H };
  const corpus = buildCorpus([JSON.stringify(h), "{broken", "", JSON.stringify(later)]);
  assert.deepEqual(corpusStats(corpus), { 1: 1, 6: 1, 24: 0 });
});

// match

test("finds the closest lookalikes at the same checkpoint and skips the query pool", () => {
  const corpus: Precedent[] = [
    prec("near", "wiped", { logValue: 4.01 }),
    prec("far", "moon", { logValue: 6, priceMove: 1 }),
    prec("mid", "held", { logValue: 4.5 }),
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
  assert.equal(s.headline, "70% chance it is wiped out");
  assert.equal(
    s.detail,
    "We found the 100 Solana tokens that looked most like this one at 6 hours old. Within 2 days, 70 were wiped out. 2 of 100 went up 5 times or more.",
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

test("ages read naturally from hours to years", () => {
  assert.equal(agePhrase(1), "1 hour");
  assert.equal(agePhrase(30), "30 hours");
  assert.equal(agePhrase(24 * 30), "30 days");
  assert.equal(agePhrase(24 * 220), "about 7 months");
  assert.equal(agePhrase(34354), "about 3 years");
});

test("bar length is 15 minutes", () => assert.equal(BAR_MS, 900_000));

test("backtest: lookalikes that carry signal beat the base rate", async () => {
  const { backtest } = await import("./backtest.ts");
  // Tokens with high value end held; low value ends wiped. Lookalikes should learn that.
  const mk = (i: number, hi: boolean): Precedent => prec(`p${i}`, hi ? "held" : "wiped", { logValue: hi ? 6 : 3 });
  const train = Array.from({ length: 200 }, (_, i) => mk(i, i % 2 === 0));
  const test = Array.from({ length: 50 }, (_, i) => mk(1000 + i, i % 2 === 0));
  const [row] = backtest(train, test, [6]);
  assert.equal(row!.baseRate, 0.5);
  assert.ok(row!.skill > 0.9);
  assert.deepEqual(backtest(train.slice(0, 5), test, [6]), []); // too little training data
});

test("counts lookalikes that stopped trading and says so", () => {
  const list = Array.from({ length: 60 }, (_, i) => ({
    precedent: { ...prec(`p${i}`, i < 56 ? "wiped" : "lost"), lastTradeH: i < 55 ? 2 : 48 },
    distance: 0.5,
  }));
  const s = summarize(list, 1);
  assert.equal(s.stopped, 55);
  assert.match(s.detail, /Within 2 days, 56 were wiped out, and 55 of them stopped trading completely./);
});

test("never says more stopped trading than were wiped out", () => {
  // Like Snowloop at 6 hours: many tokens that kept their value went quiet near the end of the window.
  const list = Array.from({ length: 60 }, (_, i) => {
    const b: Band = i < 25 ? "wiped" : i < 45 ? "lost" : "held";
    const quiet = (i < 25 && i < 10) || (i >= 25 && i < 40);
    return { precedent: { ...prec(`p${i}`, b), lastTradeH: quiet ? 40 : 48 }, distance: 0.5 };
  });
  const s = summarize(list, 6);
  assert.equal(s.stopped, 10);
  assert.match(s.detail, /Within 2 days, 25 were wiped out, and 10 of them stopped trading completely\./);
});

test("calls the stopped tokens others when the forecast is not wiped out", () => {
  const list = Array.from({ length: 60 }, (_, i) => {
    const b: Band = i < 30 ? "held" : i < 50 ? "wiped" : "lost";
    const quiet = (i >= 30 && i < 38) || i >= 55;
    return { precedent: { ...prec(`p${i}`, b), lastTradeH: quiet ? 5 : 48 }, distance: 0.5 };
  });
  const s = summarize(list, 6);
  assert.equal(s.stopped, 8);
  assert.match(s.detail, /30 roughly held and 8 others stopped trading completely\./);
});

test("replay ends on the final band and shows stopped tokens in between", () => {
  // Up 40% in the first hour, last trade at 0.5 h, final band wiped (abandoned).
  const ratio = [1, ...Array(48).fill(1.4)];
  const r = replay(ratio, 0.5, "wiped");
  assert.equal(r.length, 49);
  assert.equal(r[1], "held");
  assert.equal(r[2], "stopped");
  assert.equal(r[24], "stopped");
  assert.equal(r[25], "wiped");
  assert.equal(r[48], "wiped");
  // A token that kept trading is never "stopped".
  assert.ok(!replay([1, ...Array(48).fill(0.8)], 48, "held").includes("stopped"));
});

test("hourly path starts at 1 and records the last trade", () => {
  const t0 = 1_700_000_000;
  const cs: Candle[] = [[t0, 1, 1, 1, 1, 10], [t0 + 900, 2, 2, 2, 2, 10], [t0 + 7200, 3, 3, 3, 3, 10]];
  const p = pathAfter(cs, (t0 + 900) * 1000 + 900_000, 48)!;
  assert.equal(p.ratio[0], 1);
  assert.equal(p.ratio[2], 1.5);
  assert.equal(p.ratio[48], 1.5);
  assert.ok(Math.abs(p.lastTradeH - 1.5) < 0.01);
});

test("packed corpus round-trips within 1% and keeps every field", () => {
  const p: Precedent = {
    ...prec("pp", "wiped"),
    ratio: [1, 1.5, 15.9, 15.9, 0.02],
    lastTradeH: 0.75,
  };
  const [back] = unpackCorpus(JSON.parse(JSON.stringify(packCorpus([p]))));
  assert.equal(back!.pool, "pp");
  assert.equal(back!.band, "wiped");
  assert.equal(back!.lastTradeH, 0.75);
  back!.ratio!.forEach((r, i) => assert.ok(Math.abs(r / p.ratio![i]! - 1) < 0.01, `hour ${i}`));
  for (const k of Object.keys(p.features) as Array<keyof Features>) assert.ok(Math.abs(back!.features[k] - p.features[k]) <= Math.abs(p.features[k]) * 1e-3 + 1e-9);
});

test("blends in the usual rate so a hopeful-looking group is not taken at face value", () => {
  // 20 of 60 lookalikes wiped out (33%), but 92% of all tokens this age are.
  const list = Array.from({ length: 60 }, (_, i) => ({ precedent: prec(`p${i}`, i < 20 ? "wiped" : "held"), distance: 0.5 }));
  const s = summarize(list, 1, { wiped: 0.92, lost: 0.04, held: 0.02, doubled: 0.01, moon: 0.01 });
  const wiped = s.bands.find((b) => b.band === "wiped")!;
  assert.equal(wiped.count, 20); // real count kept for the grid
  assert.ok(Math.abs(wiped.share - (20 + 60 * 0.92) / 120) < 1e-9);
  assert.equal(s.headline, "63% chance it is wiped out");
  assert.match(s.nudge ?? "", /Of the 60 lookalikes, 20 \(33%\) were wiped out. Across all new tokens this age, 92% did./);
  assert.equal(summarize(list, 1).nudge, undefined); // no base rates, no blending
});
