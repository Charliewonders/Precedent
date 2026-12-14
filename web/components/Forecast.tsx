/** The forecast: the number, the 60 real lookalikes you can open, and the 2-day replay. */
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { LookalikeOut, PrecedentBody } from "../../src/api/precedent.ts";
import { Icon, Mark } from "./Icons.tsx";
import { BAND_LABEL, fate, ORDER, pct, stateAt, STATE_WORDS, worstFirst, type MarkState } from "../lib/words.ts";
import { CHANCE } from "../../src/engine/summary.ts";

type Verdict = NonNullable<PrecedentBody["verdict"]>;
const END = 48;
const STEP_MS = 125;

function HourPath({ l }: { l: LookalikeOut }) {
  const w = 280;
  const h = 72;
  if (l.ratio.length < 2) return null;
  const ys = l.ratio.map((r) => Math.log(Math.max(r, 1e-9)));
  const lo = Math.min(...ys, 0);
  const hi = Math.max(...ys, 0);
  const x = (t: number) => 4 + (t / END) * (w - 8);
  const y = (v: number) => (hi === lo ? h / 2 : 6 + (1 - (v - lo) / (hi - lo)) * (h - 12));
  const live = Math.min(END, Math.max(1, Math.ceil((l.lastTradeH ?? END) + 0.25)));
  const pts = ys.map((v, t) => `${x(t).toFixed(1)} ${y(v).toFixed(1)}`);
  const color = `var(--${l.band})`;
  return (
    <svg class="hour-path" viewBox={`0 0 ${w} ${h + 18}`} aria-hidden="true">
      <path d={`M4 ${y(0).toFixed(1)}H${w - 4}`} stroke="var(--line)" stroke-width="1" stroke-dasharray="2 3" />
      {live < END && <path d={`M${pts[live]}L${pts[END]}`} stroke={color} stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round" />}
      <path d={"M" + pts.slice(0, live + 1).join("L")} fill="none" stroke={color} stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx={x(0)} cy={y(ys[0]!)} r="3.5" fill="var(--ink)" />
      <text x={x(0)} y={h + 14} font-size="12" fill="var(--muted)">at the same age</text>
      <text x={x(END)} y={h + 14} font-size="12" fill="var(--muted)" text-anchor="end">2 days later</text>
    </svg>
  );
}

export function Forecast({ verdict, ageWords }: { verdict: Verdict; ageWords: string }) {
  const items = useMemo(() => worstFirst(verdict.lookalikes), [verdict]);
  const trap = items.findIndex((l) => (l.lastTradeH ?? END) < 47 && (l.ratio[END] ?? 0) >= 1.5);
  const [open, setOpen] = useState(trap >= 0 ? trap : 0);
  const [hour, setHour] = useState(END);
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setHour((t) => {
        if (t >= END) return t;
        const next = t + 1;
        if (next >= END) {
          setPlaying(false);
          setFinished(true);
        }
        return next;
      });
    }, STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  const top = verdict.bands.reduce((a, b) => (b.share > a.share ? b : a));
  const counts = new Map<MarkState, number>();
  for (const l of items) counts.set(stateAt(l, hour), (counts.get(stateAt(l, hour)) ?? 0) + 1);
  const order: MarkState[] = ["wiped", "stopped", "lost", "held", "doubled", "moon"];
  const readout = `${hour === 0 ? "At the same age" : hour === END ? "2 days later" : `Hour ${hour}`}: ${order
    .filter((k) => counts.get(k))
    .map((k) => `${counts.get(k)} ${STATE_WORDS[k]}`)
    .join(", ")}.`;

  const cols = () => (grid.current ? getComputedStyle(grid.current).gridTemplateColumns.split(" ").length : 10);
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols(), ArrowUp: -cols(), Home: -i, End: items.length - 1 - i } as Record<string, number>)[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const n = Math.min(items.length - 1, Math.max(0, i + step));
    setOpen(n);
    buttons.current[n]?.focus();
  };

  const play = () => {
    if (playing) return setPlaying(false);
    if (hour >= END) setHour(0);
    setFinished(false);
    setPlaying(true);
  };
  const playLabel = playing ? "Pause" : finished ? "Replay again" : hour < END ? "Keep playing" : "Replay the 2 days";
  const l = items[open]!;
  const n = (b: string) => items.filter((x) => x.band === b).length;
  // Counted here from the lookalikes, so saved examples and older answers read the same way.
  const stoppedWiped = items.filter((x) => x.band === "wiped" && (x.lastTradeH ?? END) < END - 1).length;

  return (
    <section class="forecast forecast-v2" aria-labelledby="fc-h">
      <div class="stack" style="gap:var(--s-2)">
        <h2 id="fc-h" class="t-small">Forecast for the next 2 days</h2>
        <p class="t-forecast forecast-number" data-band={top.band}>{pct(top.share)}</p>
        <p class="t-head">{CHANCE[top.band]}</p>
      </div>
      <p class="t-body">
        We found the {items.length} Solana tokens that looked most like this one at {ageWords} old. Within 2 days,{" "}
        <span class="t-strong">{n(top.band)} {top.band === "wiped" ? "were wiped out" : BAND_LABEL[top.band]}</span>
        {stoppedWords(stoppedWiped, top.band, n(top.band))}. Select any of them to see how it went.
      </p>
      {verdict.nudge && <p class="t-small">{verdict.nudge}</p>}
      <div class="forecast-grid" style={`--rows:${verdict.nudge ? 5 : 4}`}>
        <div class="token-grid" ref={grid} role="group" aria-label={`The ${items.length} past tokens that looked like this one. Use arrow keys to move.`}>
          {items.map((x, i) => (
            <button
              key={x.pool}
              ref={(el) => { buttons.current[i] = el; }}
              type="button"
              class="mark tok"
              tabIndex={i === open ? 0 : -1}
              aria-pressed={i === open}
              aria-label={`${x.name}: ${BAND_LABEL[x.band]}`}
              onClick={() => setOpen(i)}
              onKeyDown={(e) => onKey(e, i)}
            >
              <Mark state={stateAt(x, hour)} />
            </button>
          ))}
        </div>
        <div class="tok-card stack" aria-live="polite">
          <p class="t-small">One of the {items.length} lookalikes</p>
          <p class="t-head">{l.name}</p>
          <p class="outcome status">
            <span class="icon" aria-hidden="true"><Mark state={l.band} /></span>
            <span><span class="t-strong">{BAND_LABEL[l.band]}.</span> {fate(l)}</span>
          </p>
          <HourPath l={l} />
        </div>
      </div>
      <div class="replay">
        <button class="button is-quiet replay-play" type="button" onClick={play}>
          <Icon name={playing ? "pause" : "play"} />
          {playLabel}
        </button>
        <label class="replay-scrub">
          <span class="visually-hidden">Hour of the replay</span>
          <input
            class="replay-range"
            type="range"
            min="0"
            max={END}
            step="1"
            value={hour}
            aria-valuetext={readout}
            onInput={(e) => {
              setPlaying(false);
              setFinished(false);
              setHour(Number((e.target as HTMLInputElement).value));
            }}
          />
        </label>
        <p class="replay-readout t-small">{readout}</p>
      </div>
      <ul class="legend">
        {ORDER.map((b) => (
          <li key={b}>
            <span class="mark"><Mark state={b} /></span>
            <span class="count">{n(b)}</span>
            <span>{BAND_LABEL[b]}{b === "wiped" ? <span class="t-small" style="white-space:normal"> ({verdict.wipedMeans})</span> : null}</span>
          </li>
        ))}
        <li>
          <span class="mark"><Mark state="stopped" /></span>
          <span class="count" />
          <span>stopped trading <span class="t-small" style="white-space:normal">(during the replay; after a day with no trades it counts as wiped out)</span></span>
        </li>
      </ul>
    </section>
  );
}

/**
 * The wiped-out lookalikes that stopped trading: ", and 53 of them", or "every one" when all of them did.
 * When the forecast is not "wiped out", they are a separate group, so the sentence calls them "others".
 */
function stoppedWords(stopped: number, top: string, topCount: number): string {
  if (!stopped) return "";
  if (top === "wiped") return `, and ${stopped === topCount ? "every one" : stopped} of them stopped trading completely`;
  return ` and ${stopped} others stopped trading completely`;
}
