/**
 * Hosted API on Vercel: GET /api/precedent?token=<mint>
 * Same handler as scripts/dev-server.ts. The packed corpus (data/corpus.json, built by
 * `npm run corpus`) is uploaded at deploy time and never committed.
 */
import { handlePrecedent } from "../src/api/precedent.ts";
import { deps } from "./_deps.ts";

export async function GET(request: Request): Promise<Response> {
  const token = new URL(request.url).searchParams.get("token");
  try {
    const r = await handlePrecedent(token, deps());
    // A short shared cache: the same token checked twice in a minute costs one CoinGecko call.
    return Response.json(r.body, {
      status: r.status,
      headers: { "cache-control": r.status === 200 ? "public, s-maxage=60, stale-while-revalidate=120" : "no-store" },
    });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "server", message: "Something went wrong on our side." }, { status: 500, headers: { "cache-control": "no-store" } });
  }
}
