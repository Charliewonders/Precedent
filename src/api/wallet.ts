/**
 * GET /api/wallet?address=<wallet>&cluster=devnet|mainnet
 * Lists the tokens a wallet holds. Read only: nothing is signed, sent or stored.
 */
import { isAddress } from "../checks/solana.ts";

export type Cluster = "devnet" | "mainnet";
export const RPC: Record<Cluster, string> = {
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
};
const PROGRAMS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];
/** Most wallets hold a few tokens; a cap keeps one scan from costing hundreds of CoinGecko calls. */
export const MAX_TOKENS = 12;

export interface Holding {
  mint: string;
  amount: number;
}

export interface WalletBody {
  address: string;
  cluster: Cluster;
  holdings: Holding[];
  /** Tokens held but not listed because of MAX_TOKENS. */
  more: number;
}

export interface WalletDeps {
  tokenAccounts: (owner: string, programId: string, cluster: Cluster) => Promise<unknown>;
  /** Wait before the one retry (tests set 0). */
  retryMs?: number;
}

type Result =
  | { status: 200; body: WalletBody }
  | { status: 400 | 502; body: { error: string; message: string } };

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v !== null && typeof v === "object" ? (v as Json) : {});

export function parseHoldings(results: unknown[]): Holding[] {
  const byMint = new Map<string, number>();
  for (const r of results) {
    const list = obj(r).value;
    if (!Array.isArray(list)) continue;
    for (const a of list) {
      const info = obj(obj(obj(obj(obj(a).account).data).parsed).info);
      const amount = Number(obj(info.tokenAmount).uiAmountString ?? obj(info.tokenAmount).uiAmount);
      if (typeof info.mint !== "string" || !(amount > 0)) continue;
      byMint.set(info.mint, (byMint.get(info.mint) ?? 0) + amount);
    }
  }
  return [...byMint].map(([mint, amount]) => ({ mint, amount }));
}

export async function handleWallet(rawAddress: string | null, rawCluster: string | null, deps: WalletDeps): Promise<Result> {
  const address = (rawAddress ?? "").trim();
  const cluster: Cluster = rawCluster === "mainnet" ? "mainnet" : "devnet";
  if (!isAddress(address)) {
    return { status: 400, body: { error: "bad_address", message: "That does not look like a Solana wallet address. It should be 32 to 44 letters and numbers." } };
  }
  let results: unknown[];
  try {
    // One program at a time, with one retry: public devnet refuses calls sent together.
    results = [];
    for (const p of PROGRAMS) {
      try {
        results.push(await deps.tokenAccounts(address, p, cluster));
      } catch {
        await new Promise((r) => setTimeout(r, deps.retryMs ?? 1000));
        results.push(await deps.tokenAccounts(address, p, cluster));
      }
    }
  } catch {
    return { status: 502, body: { error: "upstream", message: `Solana ${cluster} did not answer. Please try again in a minute.` } };
  }
  const all = parseHoldings(results);
  return { status: 200, body: { address, cluster, holdings: all.slice(0, MAX_TOKENS), more: Math.max(0, all.length - MAX_TOKENS) } };
}
