/** The Blink picture: GET /api/card?w=56&l=3&h=1&d=0&m=0&name=ELSA. Pure SVG, no API calls. */
import { cardSvg } from "../src/api/actions.ts";

export function GET(request: Request): Response {
  return new Response(cardSvg(new URL(request.url).searchParams), {
    headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400, s-maxage=86400", "access-control-allow-origin": "*" },
  });
}
