/** Read-only Solana RPC calls. Mainnet reads only; nothing here signs or sends a transaction. */

export const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";

/** Solana addresses are base58, 32 to 44 characters. */
export function isAddress(s: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
}

export async function rpc(
  method: string,
  params: unknown[],
  opts: { url?: string; fetch?: typeof fetch; timeoutMs?: number } = {},
): Promise<unknown> {
  const f = opts.fetch ?? fetch;
  const res = await f(opts.url || DEFAULT_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
  });
  const body = (await res.json()) as { result?: unknown; error?: { message?: string } };
  if (!res.ok || body.error) throw new Error(`Solana RPC ${method}: ${body.error?.message ?? res.status}`);
  return body.result;
}

/** The mint account, parsed by the RPC node. */
export function getMintAccount(mint: string, opts?: Parameters<typeof rpc>[2]): Promise<unknown> {
  return rpc("getAccountInfo", [mint, { encoding: "jsonParsed", commitment: "confirmed" }], opts);
}
