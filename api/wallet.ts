/** Hosted wallet read on Vercel: GET /api/wallet?address=<wallet>&cluster=devnet|mainnet. Read only. */
import { handleWallet, RPC } from "../src/api/wallet.ts";
import { rpc } from "../src/checks/solana.ts";

export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams;
  const r = await handleWallet(q.get("address"), q.get("cluster"), {
    tokenAccounts: (owner, programId, cluster) => rpc("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }], { url: RPC[cluster] }),
  });
  // Balances change; never cache a wallet read.
  return Response.json(r.body, { status: r.status, headers: { "cache-control": "no-store" } });
}
