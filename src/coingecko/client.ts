/**
 * Small client for CoinGecko on-chain (GeckoTerminal) data.
 * With COINGECKO_API_KEY it uses the paid API (Analyst plan: all pages, higher limits).
 * Without a key it uses CoinGecko's free public on-chain endpoint (about 10 calls a minute in practice, 10 pages).
 * The key is only ever sent as a header to CoinGecko and never logged.
 */

export const PRO_BASE = "https://pro-api.coingecko.com/api/v3/onchain";
export const PUBLIC_BASE = "https://api.geckoterminal.com/api/v2";
export const NETWORK = "solana";
export const ATTRIBUTION = { text: "Data by CoinGecko API", url: "https://www.coingecko.com/en/api" };

export interface ClientOptions {
  apiKey?: string;
  fetch?: typeof fetch;
  /** Minimum gap between calls, in ms. */
  minGapMs?: number;
  retries?: number;
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export class CoinGeckoError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class CoinGeckoClient {
  readonly hasKey: boolean;
  readonly maxPages: number;
  private readonly base: string;
  private readonly headers: Record<string, string>;
  private readonly f: typeof fetch;
  private readonly minGapMs: number;
  private readonly retries: number;
  private readonly timeoutMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private last = Number.NEGATIVE_INFINITY;
  private queue: Promise<void> = Promise.resolve();

  constructor(opts: ClientOptions = {}) {
    const key = opts.apiKey?.trim();
    this.hasKey = Boolean(key);
    this.base = key ? PRO_BASE : PUBLIC_BASE;
    this.headers = { accept: "application/json", ...(key ? { "x-cg-pro-api-key": key } : {}) };
    this.maxPages = key ? 100 : 10;
    this.f = opts.fetch ?? fetch;
    this.minGapMs = opts.minGapMs ?? (key ? 150 : 6_500);
    this.retries = opts.retries ?? 4;
    this.timeoutMs = opts.timeoutMs ?? 15_000;
    this.sleep = opts.sleep ?? realSleep;
    this.now = opts.now ?? Date.now;
  }

  /**
   * GET a path under the on-chain base. Starts are spaced by the minimum gap across all callers,
   * but requests run in parallel, so slow responses do not hold up the next call.
   */
  get(path: string): Promise<unknown> {
    return this.send(path);
  }

  /** Wait for the next free start slot. */
  private slot(): Promise<void> {
    const next = this.queue.then(async () => {
      const wait = this.last + this.minGapMs - this.now();
      if (wait > 0) await this.sleep(wait);
      this.last = this.now();
    });
    this.queue = next;
    return next;
  }

  private async send(path: string): Promise<unknown> {
    let attempt = 0;
    for (;;) {
      await this.slot();

      let status = 0;
      let retryAfterMs = 0;
      try {
        const res = await this.f(this.base + path, {
          headers: this.headers,
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        status = res.status;
        if (res.ok) return await res.json();
        const ra = Number(res.headers.get("retry-after"));
        if (Number.isFinite(ra) && ra > 0) retryAfterMs = ra * 1000;
        if (status !== 429 && status < 500) {
          throw new CoinGeckoError(status, `CoinGecko returned ${status} for ${path}`);
        }
      } catch (err) {
        if (err instanceof CoinGeckoError) throw err;
        // Network error or timeout: retry below.
      }
      attempt++;
      if (attempt > this.retries) {
        throw new CoinGeckoError(status, `CoinGecko failed after ${attempt} tries for ${path}`);
      }
      await this.sleep(Math.max(retryAfterMs, Math.min(60_000, 5_000 * 2 ** (attempt - 1))));
    }
  }

  newPools(page: number): Promise<unknown> {
    return this.get(`/networks/${NETWORK}/new_pools?page=${page}`);
  }

  /** Up to 30 pools in one call. */
  pools(addresses: readonly string[]): Promise<unknown> {
    if (addresses.length === 0 || addresses.length > 30) {
      throw new RangeError("pools() takes 1 to 30 addresses");
    }
    return this.get(`/networks/${NETWORK}/pools/multi/${addresses.join(",")}`);
  }

  /** Token details: holders, creator holding, honeypot flag, launchpad status. */
  tokenInfo(token: string): Promise<unknown> {
    return this.get(`/networks/${NETWORK}/tokens/${encodeURIComponent(token)}/info`);
  }

  /**
   * 15-minute price bars for a pool, newest 1000 (about 10 days), priced in USD for the token.
   * With `beforeSec` (unix seconds), the 1000 bars before that time instead.
   */
  ohlcv(pool: string, beforeSec?: number): Promise<unknown> {
    const before = beforeSec === undefined ? "" : `&before_timestamp=${Math.floor(beforeSec)}`;
    return this.get(`/networks/${NETWORK}/pools/${encodeURIComponent(pool)}/ohlcv/minute?aggregate=15&limit=1000&currency=usd&token=base${before}`);
  }

  /** Pools that trade a token, biggest first. */
  tokenPools(token: string): Promise<unknown> {
    return this.get(`/networks/${NETWORK}/tokens/${encodeURIComponent(token)}/pools?page=1`);
  }
}
