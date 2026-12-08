/**
 * Regulated stablecoins. Their issuers keep the power to create coins, freeze accounts and
 * move coins on court order, so the raw checks read like a scam alert. This adds context.
 * Each address was checked against CoinGecko's token info on 7 Dec 2026.
 */
import type { Check } from "./checks.ts";

export interface Issuer {
  issuer: string;
  coin: string;
}

export const ISSUERS: Record<string, Issuer> = {
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { issuer: "Circle", coin: "USDC" },
  HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr: { issuer: "Circle", coin: "EURC" },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: { issuer: "Tether", coin: "USDT" },
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo": { issuer: "Paxos", coin: "PYUSD" },
  "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH": { issuer: "Paxos", coin: "USDG" },
};

const WHY: Record<string, (i: Issuer) => string> = {
  mint: (i) => `Expected for a stablecoin: ${i.issuer} creates new ${i.coin} when people deposit money.`,
  freeze: (i) => `Expected for a regulated stablecoin: ${i.issuer} can freeze accounts, for example on a court order.`,
  permanentDelegate: (i) => `Expected for a regulated stablecoin: ${i.issuer} can move coins out of an account, for example on a court order.`,
  top10: () => "Expected for a stablecoin: the largest holders are usually exchanges and the issuer's own reserve wallets.",
};

/** Danger becomes caution, with the reason, for powers a known issuer is meant to have. */
export function withIssuerContext(checks: Check[], issuer: Issuer | undefined): Check[] {
  if (!issuer) return checks;
  return checks.map((c) =>
    WHY[c.id] && c.level === "danger" ? { ...c, level: "caution", detail: `${c.detail} ${WHY[c.id]!(issuer)}` } : c,
  );
}
