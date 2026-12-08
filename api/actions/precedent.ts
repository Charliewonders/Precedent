/** Hosted Solana Action for the Blink. See src/api/actions.ts. */
import { ACTION_HEADERS, actionGet, actionPost } from "../../src/api/actions.ts";
import { handlePrecedent, type PrecedentBody } from "../../src/api/precedent.ts";
import { deps, originOf } from "../_deps.ts";

const json = (status: number, body: unknown, cache = "no-store") =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": cache, ...ACTION_HEADERS } });

export function OPTIONS(): Response {
  return json(204, null);
}

export async function GET(request: Request): Promise<Response> {
  const origin = originOf(request);
  const token = new URL(request.url).searchParams.get("token");
  if (!token) return json(200, actionGet(origin, null, null), "public, s-maxage=3600");
  try {
    const r = await handlePrecedent(token, deps());
    if (r.status === 200) return json(200, actionGet(origin, token, r.body as PrecedentBody), "public, s-maxage=60, stale-while-revalidate=120");
    return json(200, actionGet(origin, null, null, (r.body as { message: string }).message));
  } catch (err) {
    console.error(err);
    return json(500, { message: "Something went wrong on our side." });
  }
}

export function POST(request: Request): Response {
  const r = actionPost(originOf(request), new URL(request.url).searchParams.get("token"));
  return json(r.status, r.body);
}
