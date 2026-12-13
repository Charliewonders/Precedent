/** Page parts. Markup and classes match the approved Gate B screens (docs/screens.html). */
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import type { Check } from "../../src/checks/checks.ts";
import type { LookalikeOut, PrecedentBody } from "../../src/api/precedent.ts";
import { HandArrow, Icon, Mark, Wordmark, type IconName } from "./Icons.tsx";
import { money, shortAddress, worstFirst, type MarkState } from "../lib/words.ts";
import { navigate } from "../lib/router.ts";
import counts from "../example/counts.json";

export const COUNTS = counts as { at1h: number; pools: number };
import { agePhrase } from "../../src/engine/summary.ts";

/** CoinGecko's dex ids, as people write them. Unknown ids are shown as given. */
const DEX: Record<string, string> = {
  pumpswap: "PumpSwap", raydium: "Raydium", "raydium-clmm": "Raydium", "raydium-cp": "Raydium", "raydium-launchlab": "Raydium LaunchLab",
  orca: "Orca", meteora: "Meteora", "meteora-dlmm": "Meteora", "meteora-damm-v2": "Meteora", "pump-fun": "Pump.fun", lifinity: "Lifinity", phoenix: "Phoenix",
};
const dexName = (id: string) => DEX[id] ?? id;

const LEVEL_WORD: Record<Check["level"], string> = { danger: "Warning", caution: "Take care", good: "Looks fine", unknown: "Not known" };

export function Nav() {
  return (
    <header class="page">
      <nav class="nav" aria-label="Main">
        <a class="wordmark" href="/" onClick={(e) => { e.preventDefault(); navigate("/"); }}><Wordmark />Precedent</a>
        <span class="nav-links">
        <a class="nav-link" href="/wallet" onClick={(e) => { e.preventDefault(); navigate("/wallet"); }}>Your wallet</a>
        <a class="nav-link" href="/#how" onClick={(e) => { e.preventDefault(); navigate("/"); requestAnimationFrame(() => document.getElementById("how")?.scrollIntoView()); }}>How it works</a>
        </span>
      </nav>
    </header>
  );
}

export const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function Search({ initial = "", busy = false }: { initial?: string; busy?: boolean }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState("");
  const submit = (e: Event) => {
    e.preventDefault();
    const v = value.trim();
    if (!BASE58.test(v)) {
      setError("That does not look like a Solana token address. It should be 32 to 44 letters and numbers.");
      return;
    }
    setError("");
    navigate(`/t/${v}`);
  };
  return (
    <form class="search" role="search" onSubmit={submit} noValidate>
      <label class="label" for="q">Solana token address</label>
      <div class="search-row">
        <input
          class="input"
          id="q"
          name="token"
          autocomplete="off"
          spellcheck={false}
          placeholder="Paste a token address"
          value={value}
          onInput={(e) => setValue((e.target as HTMLInputElement).value)}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? "q-msg" : undefined}
        />
        <button class="button" type="submit" aria-busy={busy || undefined} aria-disabled={busy || undefined}>
          <Icon name={busy ? "loading" : "search"} />
          {busy ? "Forecasting" : "Get the forecast"}
        </button>
      </div>
      {error && (
        <p class="field-msg" id="q-msg" data-level="danger" role="alert"><Icon name="danger" /><span>{error}</span></p>
      )}
    </form>
  );
}

export function TokenHeader({ body }: { body: PrecedentBody }) {
  const [copied, setCopied] = useState("");
  const p = body.pool;
  const a = body.token.address;
  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(done);
    } catch {
      setCopied("Could not copy. Select the address in the box above instead.");
    }
    setTimeout(() => setCopied(""), 2500);
  };
  const share = async () => {
    const url = location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Precedent: ${body.token.name}`, url });
        return;
      } catch {
        // closed by the user; fall back to copying
      }
    }
    copy(url, "Link copied");
  };
  return (
    <div class="token">
      {body.token.image ? (
        <img class="token-pic" src={body.token.image} alt="" width={56} height={56} referrerpolicy="no-referrer" />
      ) : (
        <span class="token-pic" aria-hidden="true">{body.token.name.slice(0, 1)}</span>
      )}
      <div class="stack" style="gap:var(--s-1)">
        <h1 class="t-head">{body.token.name}{body.token.symbol && body.token.symbol.toLowerCase() !== body.token.name.toLowerCase() ? <> <span class="t-small" style="font-size:var(--fs-2)">{body.token.symbol}</span></> : null}</h1>
        {p && <p class="t-small">{agePhrase(p.ageH).replace(/^about /, "About ")} old. Trades on {dexName(p.dex)}. {money(p.liquidityUsd)} in its main pool.</p>}
      </div>
      <div class="token-actions">
        <button class="button is-quiet" type="button" aria-label={`Copy token address ${a}`} onClick={() => copy(a, "Address copied")}><Icon name="copy" />{shortAddress(a)}</button>
        <button class="button is-quiet" type="button" onClick={share}><Icon name="share" />Share</button>
        <p class="t-small" role="status" style="min-height:1.2em;flex-basis:100%">{copied}</p>
      </div>
    </div>
  );
}

export function CheckSummary({ checks }: { checks: Check[] }) {
  const n = (l: Check["level"]) => checks.filter((c) => c.level === l).length;
  const parts = [
    n("danger") && `${n("danger")} warning${n("danger") > 1 ? "s" : ""}`,
    n("caution") && `${n("caution")} to take care with`,
    n("unknown") && `${n("unknown")} not known`,
    n("good") && `${n("good")} fine`,
  ].filter(Boolean);
  if (!parts.length) return null;
  const lv: Check["level"] = n("danger") ? "danger" : n("caution") ? "caution" : n("unknown") ? "unknown" : "good";
  return (
    <a class="status check-sum" data-level={lv} href="#ck-h">
      <Icon name={lv} label={LEVEL_WORD[lv]} />
      <span><span class="t-strong">Safety checks: {parts.join(", ")}.</span> See the checks</span>
    </a>
  );
}

/** Real numbers from the backtest of 8 Dec 2026 (docs/backtest-2026-12-08.json, 1 hour checkpoint). */
const BACKTEST = "Tested on 1,959 past tokens: when Precedent said 80% or more would be wiped out, 95% were.";

export function Confidence({ verdict }: { verdict: NonNullable<PrecedentBody["verdict"]> }) {
  const lv: IconName = verdict.confidence === "good" ? "good" : verdict.confidence === "low" ? "caution" : "unknown";
  const head =
    verdict.confidence === "good"
      ? `Close match: ${verdict.count} lookalikes`
      : verdict.confidence === "low"
        ? verdict.confidenceWhy === "far"
          ? "Loose match: the closest past tokens still differ a lot from this one"
          : `Loose match: only ${verdict.count} lookalikes`
        : "Not enough lookalikes";
  return (
    <div class="status" data-level={lv === "good" ? "good" : lv === "caution" ? "caution" : "unknown"}>
      <Icon name={lv} label={lv === "good" ? "Looks fine" : lv === "caution" ? "Take care" : "Not known"} />
      <div class="stack" style="gap:var(--s-1)">
        <p class="t-strong">{head}</p>
        <p class="t-small">{BACKTEST}</p>
      </div>
    </div>
  );
}

export function Checks({ checks }: { checks: Check[] }) {
  return (
    <section class="stack" aria-labelledby="ck-h">
      <h2 class="t-head" id="ck-h">Safety checks</h2>
      <ul class="checks">
        {checks.map((c) => (
          <li class="check status" data-level={c.level} key={c.id}>
            <Icon name={c.level} label={LEVEL_WORD[c.level]} />
            <p class="t-strong">{c.title}</p>
            <p>{c.detail}</p>
            <p class="t-small">Source: {c.source}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Notice({ level, icon, head, children, alert }: { level: "danger" | "caution" | "unknown"; icon: IconName; head: string; children?: ComponentChildren; alert?: boolean }) {
  return (
    <div class="notice" data-level={level} role={alert ? "alert" : "status"}>
      <Icon name={icon} />
      <div class="stack"><p class="t-strong">{head}</p>{children}</div>
    </div>
  );
}

export function LoadingForecast() {
  return (
    <section class="forecast forecast-v2 is-loading" aria-labelledby="ld-h" aria-busy="true">
      <div class="stack" style="gap:var(--s-2)">
        <h2 id="ld-h" class="t-small">Forecast for the next 2 days</h2>
        <p class="t-forecast" style="color:var(--line)" aria-hidden="true">--%</p>
        <p class="t-body" role="status">Looking through {COUNTS.pools.toLocaleString("en-US")} past Solana tokens for the 60 that looked most like this one. This takes about 5 seconds.</p>
      </div>
      <div class="forecast-grid">
        <div class="token-grid" aria-hidden="true">
          {Array.from({ length: 60 }, (_, i) => (
            <span class="mark tok" key={i}>
              <svg viewBox="0 0 20 20"><rect x="2.5" y="2.5" width="15" height="15" rx="2" fill="none" stroke="var(--line)" stroke-width="1.5" stroke-dasharray="2.5 2.5" /></svg>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function MiniGrid({ states, label }: { states: MarkState[]; label: string }) {
  return (
    <div class="mini-grid" role="img" aria-label={label}>
      {states.map((s, i) => <span key={i}><Mark state={s} /></span>)}
    </div>
  );
}

/** How it works, drawn with a real token's 60 lookalikes: then, and 2 days later. */
export function How({ lookalikes, name }: { lookalikes: LookalikeOut[]; name: string }) {
  const sorted = worstFirst(lookalikes);
  const wiped = sorted.filter((l) => l.band === "wiped").length;
  return (
    <section class="how" id="how" aria-labelledby="how-h">
      <h2 class="t-head" id="how-h">How it works</h2>
      <div class="how-diagram">
        <figure class="how-step">
          <div class="how-art">
            <svg class="one-token" viewBox="0 0 120 80" aria-hidden="true">
              <circle cx="30" cy="40" r="22" fill="none" stroke="var(--held)" stroke-width="7" />
              <path d="M58 30c10-8 22-11 34-9" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linecap="round" />
              <text x="62" y="58" font-size="15" fill="var(--ink)" style="font-stretch:88%">1 hour old</text>
            </svg>
          </div>
          <figcaption><span class="t-strong">You paste a new token.</span> We read its first hours from CoinGecko: price moves, trading, how much is in its pool.</figcaption>
        </figure>
        <HandArrow />
        <figure class="how-step">
          <div class="how-art"><MiniGrid states={sorted.map(() => "held")} label="60 past tokens, as they looked at 1 hour old" /></div>
          <figcaption><span class="t-strong">We find its 60 closest lookalikes</span> among {COUNTS.at1h.toLocaleString("en-US")} past Solana tokens, at the same age. Back then, all of them looked fine.</figcaption>
        </figure>
        <HandArrow />
        <figure class="how-step">
          <div class="how-art"><MiniGrid states={sorted.map((l) => l.band)} label={`The same 60 tokens 2 days later: ${wiped} wiped out`} /></div>
          <figcaption><span class="t-strong">We show what happened to them.</span> Here, for {name}: {wiped} of 60 were wiped out within 2 days. With fewer than 20 lookalikes, we will not guess.</figcaption>
        </figure>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer class="page footer">
      <a href="https://www.coingecko.com/en/api" rel="noopener">Data by CoinGecko API</a>
      <span>Token checks read from the Solana blockchain.</span>
      <span>Not financial advice. How past tokens did does not decide how this one will do.</span>
    </footer>
  );
}
