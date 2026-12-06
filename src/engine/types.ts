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
  volumeH1: number;
  volumeH24: number;
  buysH1: number;
  sellsH1: number;
  tradersH24: number;
  priceChangeH1: number; // percent
  priceChangeH24: number; // percent
}

/** Numbers that describe how a pool looks at a given age. */
export interface Features {
  logLiquidity: number;
  turnover: number; // log of 24h volume per dollar of liquidity
  buyShare: number; // 0..1 share of buys in the last hour
  logTraders: number;
  priceMove: number; // log ratio of price now vs 24h ago (bounded)
  fdvToLiquidity: number; // log ratio
}

export const FEATURE_KEYS = [
  "logLiquidity",
  "turnover",
  "buyShare",
  "logTraders",
  "priceMove",
  "fdvToLiquidity",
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
}
