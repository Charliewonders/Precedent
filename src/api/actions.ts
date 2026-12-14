/**
 * Solana Action behind the Precedent Blink (spec v2.4). Nothing to sign: the only button
 * opens the full check on the Precedent site (an "external-link" action).
 *   GET  /api/actions/precedent?token=<mint>   the card: picture, headline, button
 *   POST /api/actions/precedent?token=<mint>   answers with the link to /t/<mint>
 *   GET  /api/card?w=56&l=3&h=1&d=0&m=0&name=Elsa   the card picture (SVG), no API calls
 */
import { BANDS, type Band } from "../engine/types.ts";
import { isAddress } from "../checks/solana.ts";
import { MAX_AGE_H, type PrecedentBody } from "./precedent.ts";
import { agePhrase } from "../engine/summary.ts";

export const ACTION_HEADERS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
  "access-control-allow-headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Action-Version, X-Blockchain-Ids",
  "access-control-expose-headers": "X-Action-Version, X-Blockchain-Ids",
  "x-action-version": "2.4",
  "x-blockchain-ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
};

/** actions.json at the site root: links on /t/<mint> unfurl as this Blink. */
export const ACTIONS_JSON = {
  rules: [
    { pathPattern: "/t/*", apiPath: "/api/actions/precedent?token=*" },
    { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
  ],
};

const LETTER: Record<Band, string> = { wiped: "w", lost: "l", held: "h", doubled: "d", moon: "m" };
const ASK = { name: "token", label: "Paste a Solana token address", required: true };

export interface ActionGet {
  type: "action";
  icon: string;
  title: string;
  description: string;
  label: string;
  disabled?: boolean;
  error?: { message: string };
  links: { actions: Array<{ type: "external-link"; label: string; href: string; parameters?: (typeof ASK)[] }> };
}

/** The card for a token. `body` is the normal /api/precedent answer, or null when there is no token yet. */
export function actionGet(origin: string, token: string | null, body: PrecedentBody | null, error?: string): ActionGet {
  if (!token || !body) {
    return {
      type: "action",
      icon: `${origin}/api/card`,
      title: "Precedent: how tokens like this one turned out",
      description: error ?? "Paste a new Solana token. See how the 60 tokens that looked most like it at the same age did 2 days later.",
      label: "Get the forecast",
      links: { actions: [{ type: "external-link", label: "Get the forecast", href: "/api/actions/precedent?token={token}", parameters: [ASK] }] },
    };
  }
  const v = body.verdict && body.verdict.confidence !== "none" ? body.verdict : null;
  const name = body.token.symbol && body.token.symbol !== body.token.name ? `${body.token.name} (${body.token.symbol})` : body.token.name || "This token";
  const q = new URLSearchParams({ name: body.token.symbol || body.token.name || "" });
  if (v) for (const b of v.bands) q.set(LETTER[b.band], String(b.count));
  return {
    type: "action",
    icon: `${origin}/api/card?${q}`,
    title: v
      ? `${name}: ${v.headline} within 2 days`
      : body.issuer
        ? `${name}: a regulated stablecoin from ${body.issuer.issuer}`
        : `${name}: no lookalike forecast`,
    description: v
      ? `${v.detail} Past results do not decide this token's future. Not financial advice.`
      : body.issuer
        ? `${body.issuer.issuer} can create new coins and freeze accounts. That is how regulated stablecoins work. The full page has the safety checks.`
        : `${blinkNote(body)} The full page has the safety checks.`,
    label: "See the full check",
    links: { actions: [{ type: "external-link", label: "See the full check", href: `/api/actions/precedent?token=${token}` }] },
  };
}

export function actionPost(origin: string, token: string | null): { status: number; body: unknown } {
  if (!token || !isAddress(token)) return { status: 400, body: { message: "That does not look like a Solana token address." } };
  return { status: 200, body: { type: "external-link", externalLink: `${origin}/t/${token}` } };
}

/** Escape text for SVG. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const COLOR: Record<Band, string> = { wiped: "#7A1F3D", lost: "#8A5D0C", held: "#5E6A78", doubled: "#1C6B54", moon: "#1F5BB8" };
const WORDS: Record<Band, string> = { wiped: "wiped out", lost: "lost most of their value", held: "roughly held", doubled: "doubled or better", moon: "went up 5 times or more" };

/** One mark, same shapes as the app: square, falling and rising triangles, ring, dot. */
function mark(band: Band, x: number, y: number, s: number): string {
  const c = COLOR[band];
  const k = s / 20;
  const t = (d: string) => `<path transform="translate(${x} ${y}) scale(${k})" d="${d}" fill="${c}"/>`;
  if (band === "wiped") return `<rect x="${x + k}" y="${y + k}" width="${18 * k}" height="${18 * k}" rx="${2 * k}" fill="${c}"/>`;
  if (band === "lost") return t("M2 3h16L10 18z");
  if (band === "doubled") return t("M10 2l8 15H2z");
  if (band === "held") return `<circle cx="${x + 10 * k}" cy="${y + 10 * k}" r="${7.5 * k}" fill="none" stroke="${c}" stroke-width="${3 * k}"/>`;
  return `<circle cx="${x + 10 * k}" cy="${y + 10 * k}" r="${9 * k}" fill="${c}"/>`;
}

/** The Blink picture: the lookalikes as marks, worst first, with the headline. 1:1, as Blinks expect. */
export function cardSvg(q: URLSearchParams): string {
  const counts = BANDS.map((b) => [b, Math.max(0, Math.min(60, Number(q.get(LETTER[b])) || 0))] as const);
  const total = counts.reduce((a, [, n]) => a + n, 0);
  const name = esc((q.get("name") ?? "").slice(0, 24));
  const W = 600;
  const font = `font-family="Archivo, 'Helvetica Neue', Arial, sans-serif"`;
  let body = "";
  if (total === 0) {
    // No token yet: the brand card. Ten columns of grey rings waiting to be filled.
    for (let i = 0; i < 60; i++) body += `<circle cx="${66 + (i % 10) * 52}" cy="${236 + Math.floor(i / 10) * 52}" r="16" fill="none" stroke="#8798A8" stroke-width="3"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="${W}" height="${W}"><rect width="${W}" height="${W}" fill="#E8EEF3"/><text x="40" y="92" ${font} font-size="46" font-weight="700" fill="#0F2233">Precedent</text><text x="40" y="146" ${font} font-size="26" fill="#45596B">Every token has a precedent.</text>${body}<text x="40" y="560" ${font} font-size="20" fill="#45596B">Data by CoinGecko API</text></svg>`;
  }
  const order = counts.flatMap(([b, n]) => Array.from({ length: n }, () => b));
  const top = [...counts].sort((a, b) => b[1] - a[1])[0]!;
  const pct = Math.round((top[1] / total) * 100);
  order.forEach((b, i) => {
    body += mark(b, 44 + (i % 10) * 52, 214 + Math.floor(i / 10) * 52, 36);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="${W}" height="${W}"><rect width="${W}" height="${W}" fill="#E8EEF3"/>` +
    `<text x="40" y="70" ${font} font-size="26" fill="#45596B">${name ? `${name}: ` : ""}${total} lookalikes, 2 days later</text>` +
    `<text x="40" y="150" ${font} font-size="76" font-weight="700" fill="${COLOR[top[0]]}">${pct}% <tspan font-size="40">${WORDS[top[0]]}</tspan></text>` +
    body +
    `<text x="40" y="560" ${font} font-size="20" fill="#45596B">Precedent. Data by CoinGecko API. Not financial advice.</text></svg>`;
}

/** The API's note talks about "the checks below"; a Blink has no "below". */
function blinkNote(body: PrecedentBody): string {
  if (!body.pool) return body.note ?? "It has no trading pool on CoinGecko yet, so there is nothing to compare.";
  if (body.pool.ageH > MAX_AGE_H) return `Precedent compares new tokens in their first ${agePhrase(MAX_AGE_H)}. This one is ${agePhrase(body.pool.ageH)} old.`;
  return "It has not traded enough yet to compare. Try again in a few minutes.";
}
