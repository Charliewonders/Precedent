import { test } from "node:test";
import assert from "node:assert/strict";
import { actionGet, actionPost, cardSvg, ACTION_HEADERS } from "./actions.ts";
import type { PrecedentBody } from "./precedent.ts";

const T = "ESErY96ecyd7segEnG3aTDiyLAUjwdGNBbw53DkUkgxE";
const body = {
  token: { address: T, name: "Elsa", symbol: "ELSA", image: null },
  verdict: {
    confidence: "good", headline: "93% wiped out", detail: "We found the 60 Solana tokens...",
    bands: [{ band: "wiped", count: 56, share: 0.93 }, { band: "lost", count: 3, share: 0.05 }, { band: "held", count: 1, share: 0.02 }, { band: "doubled", count: 0, share: 0 }, { band: "moon", count: 0, share: 0 }],
  },
  note: null,
} as unknown as PrecedentBody;

test("Blink card for a token links to the full check, nothing to sign", () => {
  const a = actionGet("https://p.test", T, body);
  assert.equal(a.title, "Elsa (ELSA): 93% wiped out within 2 days");
  assert.match(a.icon, /^https:\/\/p\.test\/api\/card\?name=ELSA&w=56&l=3&h=1&d=0&m=0$/);
  assert.equal(a.links.actions[0]!.type, "external-link");
  assert.match(a.description, /Not financial advice/);
  assert.deepEqual(actionPost("https://p.test", T), { status: 200, body: { type: "external-link", externalLink: `https://p.test/t/${T}` } });
  assert.equal(actionPost("https://p.test", "nope").status, 400);
  assert.equal(ACTION_HEADERS["access-control-allow-origin"], "*");
});

test("Blink without a token asks for one", () => {
  const a = actionGet("https://p.test", null, null);
  assert.equal(a.links.actions[0]!.parameters![0]!.name, "token");
  assert.match(a.links.actions[0]!.href, /\{token\}/);
});

test("card picture draws one mark per lookalike and escapes the name", () => {
  const svg = cardSvg(new URLSearchParams({ w: "56", l: "3", h: "1", name: "<b>&" }));
  assert.match(svg, /93% <tspan/);
  assert.match(svg, /&lt;b&gt;&amp;/);
  assert.equal((svg.match(/<rect x=/g) ?? []).length, 56);
  assert.match(cardSvg(new URLSearchParams()), /Every token has a precedent/);
});
