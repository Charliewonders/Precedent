/** Served at /actions.json (see vercel.json): tells wallets and X that /t/<mint> links are Blinks. */
import { ACTION_HEADERS, ACTIONS_JSON } from "../src/api/actions.ts";

export function GET(): Response {
  return Response.json(ACTIONS_JSON, { headers: { ...ACTION_HEADERS, "cache-control": "public, max-age=3600" } });
}
export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: ACTION_HEADERS });
}
