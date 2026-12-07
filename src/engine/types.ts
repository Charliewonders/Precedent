/** One observation of one pool at one moment, cleaned from CoinGecko on-chain data. */
export interface PoolSnapshot {
  pool: string;
  token: string;
  name: string;
  dex: string;
  createdAt: number; // ms since epoch
  observedAt: number; // ms since epoch
  priceUsd: number;
  liquidityUsd: number;
  fdvUsd: number;
  supply: number; // tokens in existence (FDV / price); NaN when unknown
  volumeH1: number;
  volumeH24: number;
  buysH1: number;
  sellsH1: number;
  tradersH24: number;
  priceChangeH1: number; // percent
  priceChangeH24: number; // percent
}

/** One price bar from CoinGecko OHLCV: [startSeconds, open, high, low, close, volumeUsd]. */
export type Candle = [number, number, number, number, number, number];

/**
 * How a token looked at a given age, computed only from its price history up to that moment.
 * The same function runs on past tokens and on the token being checked, so they compare fairly.
 */
export interface Features {
  logValue: number; // log10 of the token's total value (price x supply) in USD
  priceMove: number; // log10 of price now vs first trade
  drawdown: number; // log10 of price now vs highest price so far (0 or below)
  logVolume: number; // log10 of 1 + all USD traded so far
  activeShare: number; // 0..1 share of 15-minute bars that had trades
  recentShare: number; // 0..1 share of volume traded in the last quarter of the window
}

export const FEATURE_KEYS = [
  "logValue",
  "priceMove",
  "drawdown",
  "logVolume",
  "activeShare",
  "recentShare",
] as const satisfies readonly (keyof Features)[];

export type Band = "wiped" | "lost" | "held" | "doubled" | "moon";

export const BANDS: readonly Band[] = ["wiped", "lost", "held", "doubled", "moon"];

/** A past pool seen at a checkpoint age, with what happened afterwards. */
export interface Precedent {
  pool: string;
  name: string;
  checkpointH: number;
  features: Features;
  change: number; // fraction, e.g. -0.95 = lost 95%
  band: Band;
  horizonH: number; // hours between the checkpoint and the outcome
  /** Hourly price after the checkpoint, as a ratio of the checkpoint price (index 0 = 1). */
  ratio?: number[];
  /** Hours after the checkpoint of the last trade inside the window. */
  lastTradeH?: number;
}

/** A past pool's full record, as stored by the backfill (data/history.jsonl). */
export interface History {
  pool: string;
  token: string;
  name: string;
  dex: string;
  createdAt: number; // ms
  supply: number;
  fetchedAt: number; // ms, when the candles were read
  candles: Candle[]; // 15-minute bars, oldest first
}
