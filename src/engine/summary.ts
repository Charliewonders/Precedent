import { BAND_WORDS } from "./outcome.ts";
import type { Lookalike } from "./match.ts";
import { BANDS, type Band } from "./types.ts";

/** Fewer lookalikes than this and we say so instead of giving a number. */
export const MIN_LOOKALIKES = 20;
/** Below this many, or when matches are far apart, confidence is low. */
export const GOOD_LOOKALIKES = 50;
/** Median distance above which the matches are only loosely similar. */
export const LOOSE_DISTANCE = 2.5;
/**
 * How many "typical" tokens we blend in before reading the lookalikes. Lookalike groups of 60 can
 * look hopeful by chance; the 8 Dec backtest showed the low forecasts came true far less often than
 * they said. Blending in 60 tokens at the usual rate fixed that and tested best (k 60, prior 60).
 */
export const PRIOR = 60;

/** The forecast reads as a chance for this token, not a count of its lookalikes. */
export const CHANCE: Record<Band, string> = {
  wiped: "chance it is wiped out",
  lost: "chance it loses most of its value",
  held: "chance it roughly holds",
  doubled: "chance it doubles or better",
  moon: "chance it goes up 5 times or more",
};

export type BaseRates = Partial<Record<Band, number>>;

/** Share of each outcome among all past tokens at one checkpoint. */
export function baseRates(corpus: readonly { checkpointH: number; band: Band }[], checkpointH: number): BaseRates {
  const at = corpus.filter((p) => p.checkpointH === checkpointH);
  const out: BaseRates = {};
  for (const b of BANDS) out[b] = at.length ? at.filter((p) => p.band === b).length / at.length : 0;
  return out;
}

export type Confidence = "none" | "low" | "good";

export interface BandShare {
  band: Band;
  count: number;
  share: number; // 0..1
}

export interface Summary {
  confidence: Confidence;
  /** Why confidence is low: too few lookalikes, or they sit far from this token. */
  confidenceWhy?: "few" | "far";
  count: number;
  checkpointH: number;
  horizonH: number; // median wait between checkpoint and outcome
  bands: BandShare[];
  headline: string;
  detail: string;
  /** Plain note shown when blending in the usual rate moved the number noticeably. */
  nudge?: string;
  /** Wiped-out lookalikes that had stopped trading for good before the end of the window. */
  stopped: number;
  examples: Lookalike[];
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function agePhrase(h: number): string {
  if (h < 2) return "1 hour";
  if (h < 48) return `${Math.round(h)} hours`;
  const days = h / 24;
  if (days < 60) return `${Math.round(days)} days`;
  if (days < 730) return `about ${Math.round(days / 30.4)} months`;
  return `about ${Math.floor(days / 365.25)} years`;
}

export function horizonPhrase(h: number): string {
  if (h < 36) return "a day";
  if (h < 156) return `${Math.round(h / 24)} days`;
  if (h < 240) return "a week";
  return `${Math.round(h / 24)} days`;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

/** Three real lookalikes to show: the closest of the most common outcome, the closest best outcome, and one more. */
function pickExamples(list: Lookalike[], top: Band): Lookalike[] {
  const picks: Lookalike[] = [];
  const add = (l: Lookalike | undefined) => {
    if (l && !picks.includes(l)) picks.push(l);
  };
  add(list.find((l) => l.precedent.band === top));
  add(list.find((l) => l.precedent.band === "moon") ?? list.find((l) => l.precedent.band === "doubled"));
  add(list.find((l) => l.precedent.band !== top && !picks.includes(l)));
  for (const l of list) if (picks.length < 3) add(l);
  return picks;
}

/**
 * Turn lookalikes into the verdict a newcomer reads. It reports what happened to similar
 * tokens; it never tells anyone to buy or sell.
 */
export function summarize(list: Lookalike[], checkpointH: number, base?: BaseRates, prior = PRIOR): Summary {
  const count = list.length;
  const horizonH = median(list.map((l) => l.precedent.horizonH));
  const m = base ? prior : 0;
  // `count` stays the real number of lookalikes; `share` is the blended estimate we report.
  const bands: BandShare[] = BANDS.map((band) => {
    const c = list.filter((l) => l.precedent.band === band).length;
    return { band, count: c, share: count + m ? (c + m * (base?.[band] ?? 0)) / (count + m) : 0 };
  });

  if (count < MIN_LOOKALIKES) {
    return {
      confidence: "none",
      count,
      checkpointH,
      horizonH,
      bands,
      headline: "Not enough lookalikes yet",
      stopped: 0,
      detail: `We have only ${count} past token${count === 1 ? "" : "s"} like this at ${agePhrase(checkpointH)} old. That is too few to say what usually happens, so we will not guess.`,
      examples: list.slice(0, 3),
    };
  }

  const top = [...bands].sort((a, b) => b.share - a.share || b.count - a.count || BANDS.indexOf(a.band) - BANDS.indexOf(b.band))[0]!;
  const moon = bands.find((b) => b.band === "moon")!;
  const loose = median(list.map((l) => l.distance)) > LOOSE_DISTANCE;
  const confidence: Confidence = count < GOOD_LOOKALIKES || loose ? "low" : "good";
  const confidenceWhy = count < GOOD_LOOKALIKES ? "few" : loose ? "far" : undefined;

  const headline = `${pct(top.share)} ${CHANCE[top.band]}`;
  // Only wiped-out lookalikes count: a token that went quiet for an hour or two but kept its price is
  // not "stopped completely", and counting it made this number larger than the wiped-out count.
  const stopped = list.filter(
    (l) => l.precedent.band === "wiped" && l.precedent.lastTradeH !== undefined && l.precedent.lastTradeH < l.precedent.horizonH - 1,
  ).length;
  const what = top.band === "wiped" ? "were wiped out" : BAND_WORDS[top.band].split(" (")[0];
  const moonLine =
    moon.count === 0
      ? "None went up 5 times or more."
      : `${moon.count} of ${count} went up 5 times or more.`;
  const detail = `We found the ${count} Solana tokens that looked most like this one at ${agePhrase(checkpointH)} old. Within ${horizonPhrase(horizonH)}, ${top.count} ${what}${stopped ? (top.band === "wiped" ? `, and ${stopped === top.count ? "every one" : stopped} of them stopped trading completely` : ` and ${stopped} others stopped trading completely`) : ""}. ${moonLine}`;

  const raw = top.count / count;
  const nudge =
    base && Math.abs(top.share - raw) >= 0.03
      ? `Of the ${count} lookalikes, ${top.count} (${pct(raw)}) ${what}. Across all new tokens this age, ${pct(base[top.band] ?? 0)} did. We blend the two, because testing showed that gives truer numbers than the lookalikes alone.`
      : undefined;

  return {
    confidence,
    ...(nudge ? { nudge } : {}),
    ...(confidenceWhy ? { confidenceWhy } : {}),
    count,
    checkpointH,
    horizonH,
    bands,
    headline,
    detail,
    stopped,
    examples: pickExamples(list, top.band),
  };
}
