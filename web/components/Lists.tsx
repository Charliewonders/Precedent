import type { ComponentChildren } from "preact";
import { navigate } from "../lib/router.ts";
import { ago, clearRecent, useRecent } from "../lib/recent.ts";
import type { MarkState } from "../lib/words.ts";
import { Icon, Mark } from "./Icons.tsx";

export interface Row {
  address: string;
  name: string;
  line: string;
  band: MarkState | null;
  meta?: string;
}

/** A list of tokens, each a link to its full check. Rows with no forecast show an info icon, never a fake mark. */
export function TokenRows({ rows, label }: { rows: Row[]; label: string }) {
  return (
    <ul class="rows" aria-label={label}>
      {rows.map((r) => (
        <li key={r.address}>
          <a class="row" href={`/t/${r.address}`} onClick={(e) => { e.preventDefault(); navigate(`/t/${r.address}`); }}>
            <span class="row-mark">{r.band ? <Mark state={r.band} /> : <Icon name="info" />}</span>
            <span class="row-text">
              <span class="t-strong">{r.name}</span>
              <span class="t-small">{r.line}</span>
            </span>
            {r.meta && <span class="t-small row-meta">{r.meta}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Recent({ children }: { children?: ComponentChildren }) {
  const list = useRecent();
  if (!list.length) return null;
  return (
    <section class="stack recent" aria-labelledby="recent-h" style="gap:var(--s-3)">
      <div class="recent-head">
        <h2 id="recent-h" class="t-head">Recent</h2>
        <button class="button is-quiet" type="button" onClick={clearRecent}>Clear</button>
      </div>
      <TokenRows label="Tokens you checked on this device" rows={list.map((x) => ({ address: x.address, name: x.symbol && x.symbol.toLowerCase() !== x.name.toLowerCase() ? `${x.name} ${x.symbol}` : x.name, line: x.line, band: x.band, meta: ago(x.at) }))} />
      <p class="t-small">Kept only on this device.</p>
      {children}
    </section>
  );
}
