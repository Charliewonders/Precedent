/**
 * The Precedent verdict for one token. Framework-free: the dev server and the hosted
 * function both call handlePrecedent() and send back { status, body }.
 */
import { ISSUERS, withIssuerContext, type Issuer } from "../checks/issuers.ts";
import { coinGeckoChecks, parseMint, solanaChecks, sortChecks, type Check } from "../checks/checks.ts";
import { isAddress } from "../checks/solana.ts";
import { ATTRIBUTION } from "../coingecko/client.ts";
import { cleanCandles, featuresAt, nearestCheckpoint, CHECKPOINTS_H } from "../engine/features.ts";
import { findLookalikes } from "../engine/match.ts";
import { parsePools } from "../engine/parse.ts";
import { agePhrase, baseRates, summarize, type BaseRates, type Summary } from "../engine/summary.ts";
import { replay, WIPED_MEANS, type ReplayState } from "../engine/outcome.ts";
import type { Band, PoolSnapshot, Precedent } from "../engine/types.ts";

const rateCache = new WeakMap<readonly Precedent[], Map<number, BaseRates>>();
/** Usual outcome shares per checkpoint, worked out once per loaded corpus. */
function ratesFor(corpus: readonly Precedent[], cp: number): BaseRates {
  let m = rateCache.get(corpus);
  if (!m) rateCache.set(corpus, (m = new Map()));
  let r = m.get(cp);
  if (!r) m.set(cp, (r = baseRates(corpus, cp)));
  return r;
}

/** Past this age a token is outside the window the corpus covers. */
export const MAX_AGE_H = CHECKPOINTS_H[CHECKPOINTS_H.length - 1]! * 1.5;

export interface Deps {
  tokenPools(token: string): Promise<unknown>;
  tokenInfo(token: string): Promise<unknown>;
  mintAccount(token: string): Promise<unknown>;
  poolCandles(pool: string): Promise<unknown>;
  corpus(): readonly Precedent[];
  now(): number;
}

export interface Example {
  pool: string;
  name: string;
  change: number;
  band: Band;
  horizonH: number;
}

/** One past token in the grid: its fate and its 2 days, hour by hour. */
export interface LookalikeOut {
  pool: string;
  name: string;
  band: Band;
  change: number;
  lastTradeH: number | null;
  /** Hourly price as a ratio of the price when it looked like this token (index 0 = 1). */
  ratio: number[];
  /** One letter per hour for the replay: w l h d m, or s for "stopped trading". */
  replay: string;
}

const LETTER: Record<ReplayState, string> = { wiped: "w", lost: "l", held: "h", doubled: "d", moon: "m", stopped: "s" };

export interface PrecedentBody {
  token: { address: string; name: string; symbol: string; image: string | null };
  pool: { address: string; dex: string; ageH: number; priceUsd: number; liquidityUsd: number; volumeH24: number } | null;
  verdict: (Omit<Summary, "examples"> & { examples: Example[]; lookalikes: LookalikeOut[]; wipedMeans: string }) | null;
  note: string | null;
  /** Set for regulated stablecoins, whose issuers are meant to hold mint and freeze powers. */
  issuer: Issuer | null;
  checks: Check[];
  attribution: typeof ATTRIBUTION;
  generatedAt: string;
}

export type ApiResult =
  | { status: 200; body: PrecedentBody }
  | { status: 400 | 404 | 422 | 502; body: { error: string; message: string; token?: string } };

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v !== null && typeof v === "object" ? (v as Json) : {});

/**
 * The deepest pool where this token is the one being traded, and the token's age, taken from
 * its oldest pool (a token that moved from a launchpad to a bigger market keeps its real age).
 */
export function mainPool(
  body: unknown,
  token: string,
  now: number,
): { pool: PoolSnapshot; ageH: number } | null {
  const pools = parsePools(body, now).filter((p) => p.token === token);
  if (pools.length === 0) return null;
  pools.sort((a, b) => b.liquidityUsd - a.liquidityUsd);
  const first = Math.min(...pools.map((p) => p.createdAt));
  return { pool: pools[0]!, ageH: Math.max(0, (now - first) / 3_600_000) };
}

/** True when CoinGecko lists pools for this token, but only with it as the quote side (USDC, SOL and the like). */
export function onlyQuoteSide(body: unknown, token: string): boolean {
  const data = obj(body).data;
  const items = Array.isArray(data) ? data : [];
  const id = (side: string, it: unknown) => String(obj(obj(obj(obj(it).relationships)[side]).data).id ?? "").replace(/^solana_/, "");
  return items.some((it) => id("quote_token", it) === token) && !items.some((it) => id("base_token", it) === token);
}

export async function handlePrecedent(rawToken: string | null, deps: Deps): Promise<ApiResult> {
  const token = (rawToken ?? "").trim();
  if (!isAddress(token)) {
    return {
      status: 400,
      body: { error: "bad_address", message: "That does not look like a Solana token address. It should be 32 to 44 letters and numbers." },
    };
  }

  const now = deps.now();
  const [poolsR, infoR, mintR] = await Promise.allSettled([
    deps.tokenPools(token),
    deps.tokenInfo(token),
    deps.mintAccount(token),
  ]);

  const notToken = mintR.status === "fulfilled" ? notATokenMessage(mintR.value) : null;
  if (notToken) {
    const held = obj(obj(obj(obj(obj(mintR.status === "fulfilled" ? mintR.value : null).value).data).parsed).info).mint;
    return { status: 422, body: { error: "not_a_token", message: notToken, ...(typeof held === "string" ? { token: held } : {}) } };
  }

  if (poolsR.status === "rejected" && infoR.status === "rejected") {
    const status = Number((poolsR.reason as { status?: number })?.status);
    if (status === 404) {
      return { status: 404, body: { error: "not_found", message: "CoinGecko has no trades for this token on Solana." } };
    }
    return { status: 502, body: { error: "upstream", message: "CoinGecko did not answer. Try again in a minute." } };
  }

  const main = poolsR.status === "fulfilled" ? mainPool(poolsR.value, token, now) : null;
  const pool = main?.pool ?? null;
  const info = infoR.status === "fulfilled" ? obj(obj(obj(infoR.value).data).attributes) : {};

  const issuer = ISSUERS[token];
  const checks = sortChecks(withIssuerContext([
    ...(mintR.status === "fulfilled"
      ? solanaChecks(parseMint(mintR.value))
      : [{ id: "mint", level: "unknown", title: "Solana did not answer", detail: "The on-chain checks could not run just now. Try again in a minute.", source: "Solana" } satisfies Check]),
    ...(infoR.status === "fulfilled" ? coinGeckoChecks(infoR.value) : []),
  ], issuer));

  let verdict: PrecedentBody["verdict"] = null;
  let note: string | null = null;

  if (!main || !pool) {
    note = poolsR.status === "fulfilled" && onlyQuoteSide(poolsR.value, token)
      ? "On CoinGecko this token is only traded as the price of other tokens (like SOL / USDC), never as the token being bought, so there is nothing to compare."
      : "This token has no trading pool on CoinGecko yet, so there is nothing to compare.";
  } else {
    const age = main.ageH;
    if (age > MAX_AGE_H) {
      note = `Precedent compares tokens in their first ${agePhrase(MAX_AGE_H)}, when most tokens fail. This one is ${agePhrase(age)} old, so the safety checks matter more than lookalikes.`;
    } else {
      let candles: ReturnType<typeof cleanCandles> = [];
      try {
        candles = cleanCandles(obj(obj(obj(await deps.poolCandles(pool.pool)).data).attributes).ohlcv_list);
      } catch {
        // Handled below as "not enough trading yet".
      }
      const f = featuresAt(candles, pool.createdAt, now, pool.supply);
      if (!f) {
        note = "This token has not traded enough yet to compare it. Try again in a few minutes.";
      } else {
      const cp = nearestCheckpoint((now - pool.createdAt) / 3_600_000);
      const list = findLookalikes(f, cp, deps.corpus(), { excludePool: pool.pool });
      const s = summarize(list, cp, ratesFor(deps.corpus(), cp));
      verdict = {
        ...s,
        examples: s.examples.map((l) => ({
          pool: l.precedent.pool,
          name: l.precedent.name,
          change: l.precedent.change,
          band: l.precedent.band,
          horizonH: l.precedent.horizonH,
        })),
        wipedMeans: WIPED_MEANS,
        lookalikes: list.map(({ precedent: p }) => ({
          pool: p.pool,
          name: p.name.replace(/ \/ SOL$/, ""),
          band: p.band,
          change: Number(p.change.toFixed(4)),
          lastTradeH: p.lastTradeH ?? null,
          ratio: p.ratio ?? [],
          replay: p.ratio && p.lastTradeH !== undefined ? replay(p.ratio, p.lastTradeH, p.band).map((r) => LETTER[r]).join("") : "",
        })),
      };
      }
    }
  }

  const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
  const poolName = pool?.name.split(" / ")[0] ?? "";
  return {
    status: 200,
    body: {
      token: {
        address: token,
        name: str(info.name, poolName),
        symbol: str(info.symbol, poolName),
        image: str(info.image_url) || null,
      },
      pool: pool
        ? {
            address: pool.pool,
            dex: pool.dex,
            ageH: main!.ageH,
            priceUsd: pool.priceUsd,
            liquidityUsd: pool.liquidityUsd,
            volumeH24: pool.volumeH24,
          }
        : null,
      verdict,
      note,
      issuer: issuer ?? null,
      checks,
      attribution: ATTRIBUTION,
      generatedAt: new Date(now).toISOString(),
    },
  };
}

const SYSTEM_PROGRAM = "11111111111111111111111111111111";

/**
 * People often paste a wallet, or the token account inside a wallet, instead of the token.
 * Returns what to say, or null when the address is a token mint or does not exist on Solana.
 */
export function notATokenMessage(accountInfo: unknown): string | null {
  const value = obj(obj(accountInfo).value);
  if (!Object.keys(value).length) return null;
  const parsed = obj(obj(value.data).parsed);
  if (parsed.type === "mint") return null;
  if (value.owner === SYSTEM_PROGRAM) return "This looks like a wallet, not a token. Paste the token's address instead. You can find it on the token's page in your wallet or on GeckoTerminal.";
  if (parsed.type === "account") {
    const mint = obj(parsed.info).mint;
    return typeof mint === "string"
      ? `This is a token account, the place a wallet keeps one token. The token itself is ${mint}. Paste that instead.`
      : "This is a token account, the place a wallet keeps one token. Paste the token's address instead.";
  }
  return "This address is a Solana program or another kind of account, not a token. Paste the token's address instead.";
}
