/**
 * Live safety checks for a token, in plain words. Two sources:
 * - Solana: the token's mint account, read straight from the chain.
 * - CoinGecko: holder spread, creator holding, honeypot flag and launchpad status.
 * Pure functions: the fetching lives in solana.ts and the API handler.
 */

export type Level = "good" | "caution" | "danger" | "unknown";
export type Source = "Solana" | "CoinGecko";

export interface Check {
  id: string;
  level: Level;
  title: string;
  detail: string;
  source: Source;
}

/** The parts of a jsonParsed mint account we use. */
export interface MintInfo {
  program: "spl-token" | "spl-token-2022" | string;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  extensions: Array<{ extension: string; state?: Record<string, unknown> }>;
}

export const short = (a: string) => (a.length > 12 ? `${a.slice(0, 4)}...${a.slice(-4)}` : a);

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v !== null && typeof v === "object" ? (v as Json) : {});

/** Read a getAccountInfo(jsonParsed) result. Returns null if the account is not a token mint. */
export function parseMint(result: unknown): MintInfo | null {
  const value = obj(obj(result).value);
  const data = obj(value.data);
  const parsed = obj(data.parsed);
  if (parsed.type !== "mint") return null;
  const info = obj(parsed.info);
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  return {
    program: typeof data.program === "string" ? data.program : "",
    mintAuthority: str(info.mintAuthority),
    freezeAuthority: str(info.freezeAuthority),
    extensions: Array.isArray(info.extensions)
      ? info.extensions.map((e) => ({ extension: String(obj(e).extension ?? ""), state: obj(obj(e).state) }))
      : [],
  };
}

export function solanaChecks(mint: MintInfo | null): Check[] {
  if (!mint) {
    return [
      {
        id: "mint",
        level: "unknown",
        title: "Could not read this token on Solana",
        detail: "Solana did not return a token mint for this address, so the checks below could not run.",
        source: "Solana",
      },
    ];
  }
  const out: Check[] = [];
  out.push(
    mint.mintAuthority
      ? {
          id: "mint",
          level: "danger",
          title: "More of this token can still be created",
          detail: `The mint authority is still set (${short(mint.mintAuthority)}). New tokens could be created at any time, which shrinks the value of yours.`,
          source: "Solana",
        }
      : {
          id: "mint",
          level: "good",
          title: "No one can create more of this token",
          detail: "The mint authority has been removed, so the supply is fixed.",
          source: "Solana",
        },
  );
  out.push(
    mint.freezeAuthority
      ? {
          id: "freeze",
          level: "danger",
          title: "Your tokens could be frozen",
          detail: `The freeze authority is set (${short(mint.freezeAuthority)}). It could lock your tokens so you cannot sell them.`,
          source: "Solana",
        }
      : {
          id: "freeze",
          level: "good",
          title: "No one can freeze your tokens",
          detail: "The freeze authority has been removed.",
          source: "Solana",
        },
  );

  for (const { extension, state = {} } of mint.extensions) {
    switch (extension) {
      case "permanentDelegate":
        if (state.delegate)
          out.push({
            id: "permanentDelegate",
            level: "danger",
            title: "Someone can take tokens from any wallet",
            detail: `This token has a permanent delegate (${short(String(state.delegate))}) that can move or burn tokens in any holder's wallet.`,
            source: "Solana",
          });
        break;
      case "transferFeeConfig": {
        const bps = Number(obj(state.newerTransferFee).transferFeeBasisPoints ?? 0);
        if (bps > 0)
          out.push({
            id: "transferFee",
            level: bps >= 500 ? "danger" : "caution",
            title: `A ${bps / 100}% fee is taken on every transfer`,
            detail: "Each time this token moves, including when you sell, part of it is taken as a fee.",
            source: "Solana",
          });
        break;
      }
      case "transferHook":
        if (state.programId)
          out.push({
            id: "transferHook",
            level: "caution",
            title: "Transfers run extra code",
            detail: `Every transfer calls a program (${short(String(state.programId))}) that could block or change it.`,
            source: "Solana",
          });
        break;
      case "nonTransferable":
        out.push({
          id: "nonTransferable",
          level: "danger",
          title: "This token cannot be transferred",
          detail: "It is marked non-transferable, so you could not sell it.",
          source: "Solana",
        });
        break;
      case "pausableConfig":
        out.push({
          id: "pausable",
          level: state.paused ? "danger" : "caution",
          title: state.paused ? "Trading in this token is paused" : "Transfers can be paused",
          detail: "An authority can stop all transfers of this token.",
          source: "Solana",
        });
        break;
      case "defaultAccountState":
        if (state.accountState === "frozen")
          out.push({
            id: "defaultFrozen",
            level: "danger",
            title: "New holders start frozen",
            detail: "New token accounts are frozen by default until an authority unfreezes them.",
            source: "Solana",
          });
        break;
    }
  }
  return out;
}

const pct = (n: number) => `${n >= 10 ? Math.round(n) : Math.round(n * 10) / 10}%`;

/** Checks from CoinGecko's on-chain token info (`/tokens/{address}/info`). */
export function coinGeckoChecks(body: unknown): Check[] {
  const a = obj(obj(obj(body).data).attributes);
  if (Object.keys(a).length === 0) return [];
  const out: Check[] = [];

  const dev = Number(a.developer_holding_percentage);
  if (typeof a.developer_holding_percentage === "string" && Number.isFinite(dev)) {
    out.push({
      id: "creator",
      level: dev >= 20 ? "danger" : dev >= 5 ? "caution" : "good",
      title: dev >= 5 ? `The creator holds ${pct(dev)} of the supply` : "The creator holds little of the supply",
      detail:
        dev >= 5
          ? "If the creator sells, the price can fall fast."
          : `The creator's wallet holds ${pct(dev)}.`,
      source: "CoinGecko",
    });
  }

  const top10 = Number(obj(obj(a.holders).distribution_percentage).top_10);
  if (Number.isFinite(top10) && obj(obj(a.holders).distribution_percentage).top_10 != null) {
    out.push({
      id: "top10",
      level: top10 >= 50 ? "danger" : top10 >= 30 ? "caution" : "good",
      title: `The top 10 holders own ${pct(top10)}`,
      detail:
        top10 >= 30
          ? "A few wallets hold a lot. If they sell together, the price can drop sharply."
          : "Ownership is fairly spread out.",
      source: "CoinGecko",
    });
  } else {
    out.push({
      id: "top10",
      level: "unknown",
      title: "Holder spread not known yet",
      detail: "CoinGecko has not counted this token's holders yet. That is common for very new tokens.",
      source: "CoinGecko",
    });
  }

  if (a.is_honeypot === "yes") {
    out.push({
      id: "honeypot",
      level: "danger",
      title: "Flagged as a possible honeypot",
      detail: "CoinGecko flags this token as one you may be able to buy but not sell.",
      source: "CoinGecko",
    });
  }

  const lp = obj(a.launchpad_details);
  if (lp.completed === false) {
    const g = Number(lp.graduation_percentage);
    out.push({
      id: "launchpad",
      level: "caution",
      title: "Still on its launchpad",
      detail: Number.isFinite(g)
        ? `It is ${pct(g)} of the way to moving to an open market. Many tokens never get there.`
        : "It has not yet moved to an open market. Many tokens never get there.",
      source: "CoinGecko",
    });
  }
  return out;
}

/** Danger first, then caution, unknown, good. */
export function sortChecks(checks: Check[]): Check[] {
  const rank: Record<Level, number> = { danger: 0, caution: 1, unknown: 2, good: 3 };
  return [...checks].sort((x, y) => rank[x.level] - rank[y.level]);
}
