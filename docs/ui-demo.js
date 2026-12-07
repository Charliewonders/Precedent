// Classic script (no modules) so the demo pages open straight from disk.
// Gate B demo renderer. Plain functions returning HTML strings, fed by docs/sample-result.js (real data).
// Gate C turns these into Preact components with the same markup and classes.

const BANDS = ["wiped", "lost", "held", "doubled", "moon"];
const BAND_LABEL = {
  wiped: "wiped out",
  lost: "lost most of their value",
  held: "roughly held",
  doubled: "doubled or better",
  moon: "went up 5 times or more",
};
const BAND_DEFINE = {
  wiped: "lost 90% or more, or nobody traded it for a day",
  lost: "down 50 to 90%",
  held: "between down 50% and up 100%",
  doubled: "up 2 to 5 times",
  moon: "up 5 times or more",
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const pct = (x) => `${Math.round(x * 100)}%`;
const money = (x) => "$" + Math.round(x).toLocaleString("en-US");

// One shape per band, so the grid reads without colour.
function markSvg(band) {
  const c = `var(--${band})`;
  const shapes = {
    wiped: `<rect x="1" y="1" width="18" height="18" rx="2" fill="${c}"/>`,
    lost: `<path d="M2 3h16L10 18z" fill="${c}"/>`,
    held: `<circle cx="10" cy="10" r="7.5" fill="none" stroke="${c}" stroke-width="3"/>`,
    doubled: `<path d="M10 2l8 15H2z" fill="${c}"/>`,
    moon: `<circle cx="10" cy="10" r="9" fill="${c}"/>`,
  };
  return `<svg viewBox="0 0 20 20" aria-hidden="true">${shapes[band]}</svg>`;
}

const ICON_PATHS = {
  danger: `<path d="M10 2.5L18.5 17h-17z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M10 8v4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="14.6" r="1.1" fill="currentColor"/>`,
  caution: `<circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 5.5v5.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="14" r="1.1" fill="currentColor"/>`,
  good: `<circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6.2 10.3l2.5 2.5 5-5.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  unknown: `<circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7.7 7.6a2.4 2.4 0 1 1 3.3 2.3c-.7.3-1 .8-1 1.5v.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="14.6" r="1.1" fill="currentColor"/>`,
  info: `<circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 9v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="6" r="1.1" fill="currentColor"/>`,
  loading: `<circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/><path d="M10 5.5V10l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  copy: `<rect x="7" y="7" width="10" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 4.5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  share: `<circle cx="5" cy="10" r="2.3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="15" cy="4.5" r="2.3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="15" cy="15.5" r="2.3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 9l6-3.4M7 11l6 3.4" stroke="currentColor" stroke-width="2"/>`,
  search: `<circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12.5 12.5L17 17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
};
const icon = (name, label = "") =>
  `<svg class="icon" viewBox="0 0 20 20" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${ICON_PATHS[name]}</svg>`;

/** Turn band shares into exactly 100 marks (largest remainder), ordered worst to best. */
function toHundred(bands) {
  const raw = bands.map((b) => ({ band: b.band, exact: b.share * 100 }));
  const out = raw.map((r) => ({ band: r.band, n: Math.floor(r.exact), rest: r.exact - Math.floor(r.exact) }));
  let left = 100 - out.reduce((s, o) => s + o.n, 0);
  [...out].sort((a, b) => b.rest - a.rest).forEach((o) => {
    if (left > 0) {
      o.n++;
      left--;
    }
  });
  return out;
}

function marks(bands, { fill = false, label }) {
  const list = toHundred(bands).flatMap((o) => Array(o.n).fill(o.band));
  return `<ul class="marks${fill ? " is-filling" : ""}" role="img" aria-label="${esc(label)}">${list
    .map((b, i) => `<li class="mark" style="--i:${i}">${markSvg(b)}</li>`)
    .join("")}</ul>`;
}

function legend(bands, total) {
  const hundred = toHundred(bands);
  return `<ul class="legend">${BANDS.map((band) => {
    const b = bands.find((x) => x.band === band) ?? { count: 0, share: 0 };
    const n = hundred.find((x) => x.band === band)?.n ?? 0;
    return `<li><span class="mark">${markSvg(band)}</span><span class="count">${n}</span><span>${BAND_LABEL[band]}${
      total ? ` <span class="t-small">(${b.count} of ${total})</span>` : ""
    }</span></li>`;
  }).join("")}</ul>`;
}

/** Price path of a lookalike over its first 3 days, log scale, with the 2-day mark. */
function pathSvg(points, band) {
  if (!points || points.length < 2) {
    return `<svg class="path" viewBox="0 0 120 48" aria-hidden="true"><path d="M2 24h20" stroke="var(--${band})" stroke-width="2.5" stroke-linecap="round"/><circle cx="22" cy="24" r="3" fill="var(--${band})"/></svg>`;
  }
  const t0 = points[0][0];
  const span = 72 * 3600;
  const ys = points.map((p) => Math.log(Math.max(p[1], 1e-18)));
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const x = (t) => 2 + ((t - t0) / span) * 116;
  const y = (v) => (hi === lo ? 24 : 4 + (1 - (v - lo) / (hi - lo)) * 40);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)} ${y(ys[i]).toFixed(1)}`).join("");
  const last = points.at(-1);
  const h48 = x(t0 + 48 * 3600).toFixed(1);
  // After the last trade: a dotted flat line to the 2-day mark, meaning "nobody traded it".
  const lx = x(last[0]);
  const quiet = (last[0] - t0) / 3600 < 47 ? `<path d="M${lx.toFixed(1)} ${y(ys.at(-1)).toFixed(1)}H${h48}" stroke="var(--${band})" stroke-width="2" stroke-dasharray="1 4" stroke-linecap="round"/>` : "";
  return `<svg class="path" viewBox="0 0 120 48" aria-hidden="true"><path d="M${h48} 2v44" stroke="var(--line)" stroke-width="1" stroke-dasharray="2 3"/>${quiet}<path d="${d}" fill="none" stroke="var(--${band})" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(last[0]).toFixed(1)}" cy="${y(ys.at(-1)).toFixed(1)}" r="3" fill="var(--${band})"/></svg>`;
}

/** What happened to one lookalike, in words. Abandoned tokens never show a fake "-0%". */
function outcomeWords(e, points) {
  const lastTradeH = points && points.length ? (points.at(-1)[0] - points[0][0]) / 3600 : 0;
  if (e.band === "wiped" && e.change > -0.9) {
    const hrs = Math.max(1, Math.round(lastTradeH));
    const when = lastTradeH < 1 ? "in its first hour" : `after about ${hrs} hour${hrs === 1 ? "" : "s"}`;
    return Math.abs(e.change) < 0.05
      ? `Trading stopped ${when}. Nobody traded it again.`
      : `Fell ${Math.round(-e.change * 100)}%, then trading stopped ${when}.`;
  }
  if (e.change <= -0.9) return `Lost ${Math.round(-e.change * 100)}% in 2 days.`;
  if (e.change < 0) return `Lost ${Math.round(-e.change * 100)}% in 2 days.`;
  if (e.change < 1) return `Up ${Math.round(e.change * 100)}% in 2 days.`;
  return `${(1 + e.change).toFixed(1)} times the price in 2 days.`;
}

const LEVEL_WORD = { danger: "Warning", caution: "Take care", good: "Looks fine", unknown: "Not known" };

function lookalike(e, points) {
  const name = e.name.replace(/ \/ SOL$/, "");
  return `<li class="lookalike">
    <p class="t-strong">${esc(name)}</p>
    ${pathSvg(points, e.band)}
    <p class="outcome">${markIcon(e.band)}<span><span class="visually-hidden">${BAND_LABEL[e.band]}. </span>${esc(outcomeWords(e, points))}</span></p>
  </li>`;
}
const markIcon = (band) => `<span class="icon" aria-hidden="true">${markSvg(band)}</span>`;

function check(c) {
  return `<li class="check status" data-level="${c.level}">
    ${icon(c.level === "danger" ? "danger" : c.level, LEVEL_WORD[c.level])}
    <p class="t-strong">${esc(c.title)}</p>
    <p>${esc(c.detail)}</p>
    <p class="t-small">Source: ${esc(c.source)}</p>
  </li>`;
}

function nav() {
  return `<header class="page"><nav class="nav" aria-label="Main">
    <a class="wordmark" href="#">${markSvgInline()}Precedent</a>
    <a class="nav-link" href="#how">How it works</a>
  </nav></header>`;
}
const markSvgInline = () =>
  `<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><rect x="1" y="1" width="9" height="9" rx="2" fill="var(--wiped)"/><rect x="12" y="1" width="9" height="9" rx="2" fill="var(--wiped)"/><rect x="1" y="12" width="9" height="9" rx="2" fill="var(--wiped)"/><circle cx="16.5" cy="16.5" r="3.6" fill="none" stroke="var(--held)" stroke-width="2"/></svg>`;

function search({ value = "", state = "default", message = "" } = {}) {
  const invalid = state === "error";
  const busy = state === "loading";
  return `<form class="search" role="search" onsubmit="return false">
    <label class="label" for="q">Solana token address</label>
    <div class="search-row">
      <input class="input" id="q" name="token" autocomplete="off" spellcheck="false" placeholder="Paste a token address"
        value="${esc(value)}" ${invalid ? 'aria-invalid="true" aria-describedby="q-msg"' : ""} ${state === "disabled" ? "disabled" : ""}>
      <button class="button" type="submit" ${busy ? 'aria-busy="true" aria-disabled="true"' : ""} ${state === "disabled" ? "disabled" : ""}>
        ${icon(busy ? "loading" : "search")}${busy ? "Checking" : "Check token"}
      </button>
    </div>
    ${message ? `<p class="field-msg" id="q-msg" data-level="${invalid ? "danger" : "info"}">${icon(invalid ? "danger" : "info")}<span>${esc(message)}</span></p>` : ""}
  </form>`;
}

function footer(attribution) {
  return `<footer class="page footer">
    <a href="${attribution.url}">${esc(attribution.text)}</a>
    <span>Token checks read from the Solana blockchain.</span>
    <span>Not financial advice. How past tokens did does not decide how this one will do.</span>
  </footer>`;
}

function tokenLine(r) {
  const p = r.pool;
  const age = p.ageH < 2 ? "1 hour" : `${Math.round(p.ageH)} hours`;
  const a = r.token.address;
  const short = `${a.slice(0, 4)}…${a.slice(-4)}`;
  const pic = r.token.image
    ? `<img class="token-pic" src="${esc(r.token.image)}" alt="" width="56" height="56">`
    : `<span class="token-pic" aria-hidden="true">${esc(r.token.name.slice(0, 1))}</span>`;
  return `<div class="token">
    ${pic}
    <div class="stack" style="gap:var(--s-1)">
      <h1 class="t-head">${esc(r.token.name)} <span class="t-small" style="font-size:var(--fs-2)">${esc(r.token.symbol)}</span></h1>
      <p class="t-small">${age} old. Trades on ${p.dex === "pumpswap" ? "PumpSwap" : esc(p.dex)}. ${money(p.liquidityUsd)} in its main pool.</p>
    </div>
    <div class="token-actions">
      <button class="button is-quiet" type="button" aria-label="Copy token address ${esc(a)}">${icon("copy")}${short}</button>
      <button class="button is-quiet" type="button">${icon("share")}Share</button>
    </div>
  </div>`;
}

/** One line under the forecast that sums up the safety checks and jumps to them. */
function checkSummary(checks) {
  const n = (l) => checks.filter((c) => c.level === l).length;
  const parts = [
    n("danger") && `${n("danger")} warning${n("danger") > 1 ? "s" : ""}`,
    n("caution") && `${n("caution")} to take care with`,
    n("unknown") && `${n("unknown")} not known`,
    n("good") && `${n("good")} fine`,
  ].filter(Boolean);
  const lv = n("danger") ? "danger" : n("caution") ? "caution" : n("unknown") ? "unknown" : "good";
  return `<a class="status check-sum" data-level="${lv}" href="#ck-h">${icon(lv, LEVEL_WORD[lv])}<span><span class="t-strong">Safety checks: ${parts.join(", ")}.</span> See them</span></a>`;
}

function forecast(v, { fill = false } = {}) {
  const top = v.bands.reduce((a, b) => (b.share > a.share ? b : a));
  return `<section class="forecast" aria-labelledby="fc-h">
    <div class="stack" style="gap:var(--s-2)">
      <h2 id="fc-h" class="t-small">Forecast for the next 2 days</h2>
      <p class="t-forecast forecast-number" data-band="${top.band}">${pct(top.share)}</p>
      <p class="t-head">${BAND_LABEL[top.band]}</p>
    </div>
    <p class="t-body">${esc(v.detail)}</p>
    ${marks(v.bands, { fill, label: `${toHundred(v.bands).map((o) => `${o.n} in 100 ${BAND_LABEL[o.band]}`).join(", ")}` })}
    ${legend(v.bands, v.count)}
  </section>`;
}

function confidenceLine(v, backtest) {
  const lv = v.confidence === "good" ? "good" : v.confidence === "low" ? "caution" : "unknown";
  const head =
    v.confidence === "good"
      ? `Close match: ${v.count} lookalikes`
      : v.confidence === "low"
        ? `Loose match: only ${v.count} lookalikes, or they differ a lot`
        : "Not enough lookalikes";
  return `<div class="status" data-level="${lv}">${icon(lv, LEVEL_WORD[lv])}<div class="stack" style="gap:var(--s-1)">
    <p class="t-strong">${esc(head)}</p>
    ${backtest ? `<p class="t-small">${esc(backtest)}</p>` : ""}
  </div></div>`;
}

window.UI = { checkSummary, BANDS, BAND_LABEL, BAND_DEFINE, markSvg, icon, toHundred, marks, legend, pathSvg, outcomeWords, lookalike, check, nav, search, footer, tokenLine, forecast, confidenceLine };
