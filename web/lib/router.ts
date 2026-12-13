/** A tiny path router: / (home), /t/{token} (live check), /example (saved real example), /wallet (tokens in a wallet). */
import { useEffect, useState } from "preact/hooks";

export type Route = { page: "home" } | { page: "token"; token: string } | { page: "example" } | { page: "wallet" } | { page: "missing" };

export function parse(path: string): Route {
  if (path === "/" || path === "") return { page: "home" };
  if (path === "/example") return { page: "example" };
  if (path === "/wallet") return { page: "wallet" };
  const m = /^\/t\/([^/]+)\/?$/.exec(path);
  if (m) return { page: "token", token: decodeURIComponent(m[1]!) };
  return { page: "missing" };
}

export function navigate(path: string) {
  if (path !== location.pathname) history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
  // Move focus to the new view so keyboard and screen-reader users start at its top.
  requestAnimationFrame(() => document.getElementById("main-content")?.focus({ preventScroll: true }));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.pathname));
  useEffect(() => {
    const on = () => setRoute(parse(location.pathname));
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  return route;
}
