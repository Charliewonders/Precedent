/** The last 5 tokens checked, kept only in this browser (localStorage). Nothing is sent anywhere. */
import { useEffect, useState } from "preact/hooks";
import type { MarkState } from "./words.ts";

export interface RecentItem {
  address: string;
  name: string;
  symbol: string;
  /** "93% wiped out", or a short note when there is no forecast. */
  line: string;
  band: MarkState | null;
  at: number;
}

const KEY = "precedent.recent.v1";
const MAX = 5;
const EVENT = "precedent-recent";

export function readRecent(): RecentItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.address === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

function write(list: RecentItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Private mode or storage full: Recent is a nice-to-have.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function addRecent(item: RecentItem) {
  write([item, ...readRecent().filter((x) => x.address !== item.address)].slice(0, MAX));
}

export function clearRecent() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useRecent(): RecentItem[] {
  const [list, setList] = useState<RecentItem[]>(() => readRecent());
  useEffect(() => {
    const on = () => setList(readRecent());
    window.addEventListener(EVENT, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener("storage", on);
    };
  }, []);
  return list;
}

/** "just now", "5 minutes ago", "3 hours ago", "2 days ago". */
export function ago(at: number, now = Date.now()): string {
  const m = Math.round((now - at) / 60_000);
  if (m < 2) return "just now";
  if (m < 60) return `${m} minutes ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} days ago`;
}
