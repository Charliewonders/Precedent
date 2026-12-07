/** Hand-made SVG marks and icons. One shape per outcome, so nothing depends on colour alone. */
import type { MarkState } from "../lib/words.ts";

export function Mark({ state }: { state: MarkState }) {
  const c = `var(--${state === "stopped" ? "wiped" : state})`;
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      {state === "wiped" && <rect x="1" y="1" width="18" height="18" rx="2" fill={c} />}
      {state === "stopped" && <rect x="2.5" y="2.5" width="15" height="15" rx="2" fill="none" stroke={c} stroke-width="3" />}
      {state === "lost" && <path d="M2 3h16L10 18z" fill={c} />}
      {state === "held" && <circle cx="10" cy="10" r="7.5" fill="none" stroke={c} stroke-width="3" />}
      {state === "doubled" && <path d="M10 2l8 15H2z" fill={c} />}
      {state === "moon" && <circle cx="10" cy="10" r="9" fill={c} />}
    </svg>
  );
}

export type IconName = "danger" | "caution" | "good" | "unknown" | "info" | "loading" | "search" | "copy" | "share" | "play" | "pause" | "check";

const S = { fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" } as const;

export function Icon({ name, label }: { name: IconName; label?: string }) {
  return (
    <svg class="icon" viewBox="0 0 20 20" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : "true"}>
      {name === "danger" && (<><path d="M10 2.5L18.5 17h-17z" {...S} /><path d="M10 8v4.5" {...S} /><circle cx="10" cy="14.6" r="1.1" fill="currentColor" /></>)}
      {name === "caution" && (<><circle cx="10" cy="10" r="8" {...S} /><path d="M10 5.5v5.5" {...S} /><circle cx="10" cy="14" r="1.1" fill="currentColor" /></>)}
      {(name === "good" || name === "check") && (<><circle cx="10" cy="10" r="8" {...S} /><path d="M6.2 10.3l2.5 2.5 5-5.3" {...S} /></>)}
      {name === "unknown" && (<><circle cx="10" cy="10" r="8" {...S} /><path d="M7.7 7.6a2.4 2.4 0 1 1 3.3 2.3c-.7.3-1 .8-1 1.5v.4" {...S} /><circle cx="10" cy="14.6" r="1.1" fill="currentColor" /></>)}
      {name === "info" && (<><circle cx="10" cy="10" r="8" {...S} /><path d="M10 9v5" {...S} /><circle cx="10" cy="6" r="1.1" fill="currentColor" /></>)}
      {name === "loading" && (<><circle cx="10" cy="10" r="8" {...S} stroke-dasharray="3 3" /><path d="M10 5.5V10l3 2" {...S} /></>)}
      {name === "search" && (<><circle cx="8.5" cy="8.5" r="5.5" {...S} /><path d="M12.5 12.5L17 17" {...S} /></>)}
      {name === "copy" && (<><rect x="7" y="7" width="10" height="10" rx="2" {...S} /><path d="M13 4.5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h.5" {...S} /></>)}
      {name === "share" && (<><circle cx="5" cy="10" r="2.3" {...S} /><circle cx="15" cy="4.5" r="2.3" {...S} /><circle cx="15" cy="15.5" r="2.3" {...S} /><path d="M7 9l6-3.4M7 11l6 3.4" {...S} /></>)}
      {name === "play" && <path d="M6 4l10 6-10 6z" fill="currentColor" />}
      {name === "pause" && <path d="M5 4h3.5v12H5zM11.5 4H15v12h-3.5z" fill="currentColor" />}
    </svg>
  );
}

export function Wordmark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" rx="2" fill="var(--wiped)" />
      <rect x="12" y="1" width="9" height="9" rx="2" fill="var(--wiped)" />
      <rect x="1" y="12" width="9" height="9" rx="2" fill="var(--wiped)" />
      <circle cx="16.5" cy="16.5" r="3.6" fill="none" stroke="var(--held)" stroke-width="2" />
    </svg>
  );
}

/** A hand-drawn arrow, a little uneven on purpose. */
export function HandArrow() {
  return (
    <svg class="hand-arrow" viewBox="0 0 96 40" aria-hidden="true">
      <path d="M3 22c14-9 29-13 45-11 13 1.6 24 6 38 13" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" />
      <path d="M76 15.5l11 9-13.5 3.2" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
