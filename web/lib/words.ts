/** Plain words and small numbers for the UI. Every sentence here is in docs/copy.json too. */
import type { LookalikeOut } from "../../src/api/precedent.ts";
import type { Band } from "../../src/engine/types.ts";

export type MarkState = Band | "stopped";

export const ORDER: readonly Band[] = ["wiped", "lost", "held", "doubled", "moon"];

export const BAND_LABEL: Record<Band, string> = {
  wiped: "wiped out",
  lost: "lost most of their value",
  held: "roughly held",
  doubled: "doubled or better",
  moon: "went up 5 times or more",
};

export const STATE_WORDS: Record<MarkState, string> = { ...BAND_LABEL, stopped: "stopped trading" };

const LETTER: Record<string, MarkState> = { w: "wiped", l: "lost", h: "held", d: "doubled", m: "moon", s: "stopped" };

/** State of one lookalike at hour t of the replay (the API sends one letter per hour). */
export function stateAt(l: LookalikeOut, t: number): MarkState {
  return LETTER[l.replay[t] ?? ""] ?? l.band;
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const money = (x: number) => "$" + Math.round(x).toLocaleString("en-US");
export const hours = (h: number) => {
  const n = Math.max(1, Math.round(h));
  return `${n} hour${n === 1 ? "" : "s"}`;
};
const times = (r: number) => (r >= 10 ? Math.round(r) : Number(r.toFixed(1))).toString();

/** What happened to one lookalike, in one true sentence, from its real hourly prices. */
export function fate(l: LookalikeOut): string {
  const end = l.ratio.length ? l.ratio[l.ratio.length - 1]! : 1 + l.change;
  const last = l.lastTradeH ?? 48;
  if (last < 47) {
    if (end >= 1.5) return `Went up ${times(end)} times, then nobody traded it again. A price nobody pays is not a price.`;
    if (end <= 0.1) return `Lost ${Math.round((1 - end) * 100)}%, then trading stopped.`;
    if (end >= 1.05) return `Went up ${Math.round((end - 1) * 100)}%, then nobody traded it again${last < 1 ? " after its first hour" : ""}.`;
    if (last < 1) return "Trading stopped in its first hour. Nobody traded it again.";
    return end < 0.95
      ? `Fell ${Math.round((1 - end) * 100)}%, then trading stopped after about ${hours(last)}.`
      : `Trading stopped after about ${hours(last)}.`;
  }
  if (end < 1) return `Lost ${Math.round((1 - end) * 100)}% in 2 days.`;
  if (end < 2) return `Up ${Math.round((end - 1) * 100)}% in 2 days.`;
  return `${times(end)} times the price in 2 days.`;
}

/** Worst outcome first, then lowest final price, so the grid reads like a forecast map. */
export function worstFirst(list: readonly LookalikeOut[]): LookalikeOut[] {
  const end = (l: LookalikeOut) => l.ratio[l.ratio.length - 1] ?? 1 + l.change;
  return [...list].sort((a, b) => ORDER.indexOf(a.band) - ORDER.indexOf(b.band) || end(a) - end(b));
}

export const shortAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
