import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import "../src/ui/tokens.css";
import "../src/ui/components.css";
import "./app.css";
import type { PrecedentBody } from "../src/api/precedent.ts";
import { agePhrase } from "../src/engine/summary.ts";
import { Forecast } from "./components/Forecast.tsx";
import { Mark } from "./components/Icons.tsx";
import { BASE58, COUNTS, CheckSummary, Checks, Confidence, Footer, How, LoadingForecast, Nav, Notice, Search, TokenHeader } from "./components/Parts.tsx";
import { Recent } from "./components/Lists.tsx";
import { WalletPage } from "./components/Wallet.tsx";
import { addRecent } from "./lib/recent.ts";
import { navigate, useRoute } from "./lib/router.ts";
import { ORDER } from "./lib/words.ts";
import example from "./example/elsa.json";
import hundred from "./example/hundred.json";

type Hero = { name: string; band: (typeof ORDER)[number]; change: number };
const EXAMPLE = example as unknown as { savedAt: string; body: PrecedentBody };

function Home() {
  const tokens = [...(hundred as Hero[])].sort((a, b) => ORDER.indexOf(a.band) - ORDER.indexOf(b.band));
  const wiped = tokens.filter((t) => t.band === "wiped").length;
  useEffect(() => { document.title = "Precedent: how tokens like this one turned out"; }, []);
  return (
    <main class="page">
      <section class="hero">
        <div class="stack" style="gap:var(--s-5)">
          <h1>Every token has a precedent.</h1>
          <p class="t-body">Paste a new Solana token. See how the tokens that looked just like it turned out two days later.</p>
          <Search />
          <p>
            <a class="button is-quiet" href="/example" onClick={(e) => { e.preventDefault(); navigate("/example"); }}>
              See an example: Elsa, 1 hour old
            </a>
          </p>
        </div>
        <figure class="hero-grid" style="margin:0">
          <ul class="marks is-filling" role="img" aria-label={`100 real Solana tokens: ${wiped} wiped out within 2 days`}>
            {tokens.map((t, i) => <li class="mark" style={`--i:${i}`} key={i}><Mark state={t.band} /></li>)}
          </ul>
          <figcaption class="t-body">
            100 real Solana tokens, picked evenly from the {COUNTS.at1h.toLocaleString("en-US")} we checked at 1 hour old. <span class="t-strong">2 days later, {wiped} were wiped out.</span>
          </figcaption>
        </figure>
      </section>
      <Recent />
      <How lookalikes={EXAMPLE.body.verdict!.lookalikes} name="Elsa" />
    </main>
  );
}

function Result({ body, savedAt }: { body: PrecedentBody; savedAt?: string }) {
  const v = body.verdict;
  useEffect(() => { document.title = `${body.token.name}: Precedent`; }, [body]);
  const hasForecast = !!v && v.confidence !== "none";
  const notices = (
    <>
      {body.issuer && (
        <Notice level="unknown" icon="info" head={`${body.issuer.coin} is a regulated stablecoin from ${body.issuer.issuer}`}>
          <p>{body.issuer.issuer} can create new coins and freeze accounts. That is how regulated stablecoins work, not a sign of a scam, so those checks are marked "take care" instead of red.</p>
        </Notice>
      )}
      {body.pool && body.pool.liquidityUsd < 100 && (
        <Notice level="danger" icon="danger" head="Its main pool is almost empty">
          <p>There is less than $100 in it, so there is almost nobody to sell to.{hasForecast ? " The forecast below shows what happened to tokens like it." : ""}</p>
        </Notice>
      )}
      {v && v.confidence === "none" && <Notice level="unknown" icon="unknown" head={v.headline}><p>{v.detail}</p></Notice>}
      {!v && body.note && <Notice level="unknown" icon="info" head={body.pool ? "Too old to compare" : "Nothing to compare yet"}><p>{body.note}</p></Notice>}
    </>
  );
  return (
    <main class="page">
      <Search initial={body.token.address} />
      {savedAt && (
        <Notice level="unknown" icon="info" head="A saved example">
          <p>This is a real check of Elsa, saved on {new Date(savedAt).toUTCString().slice(5, 16)} when it was 1 hour old. Paste any new token above for a live check.</p>
        </Notice>
      )}
      <TokenHeader body={body} />
      {hasForecast ? (
        <>
          {notices}
          <Forecast verdict={v!} ageWords={agePhrase(v!.checkpointH)} />
          <div class="result">
            <div class="stack" style="gap:var(--s-5)">
              <CheckSummary checks={body.checks} />
              <Confidence verdict={v!} />
            </div>
            <Checks checks={body.checks} />
          </div>
        </>
      ) : (
        /* No forecast: the notices fill the left column and the checks sit beside them, so no side is left empty. */
        <div class="result">
          <div class="stack" style="gap:var(--s-5)">{notices}</div>
          <Checks checks={body.checks} />
        </div>
      )}
    </main>
  );
}

type Load = { state: "loading" } | { state: "done"; body: PrecedentBody } | { state: "error"; message: string; retry: boolean; token?: string };

function Live({ token }: { token: string }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!BASE58.test(token)) {
      setLoad({ state: "error", message: "That does not look like a Solana token address. It should be 32 to 44 letters and numbers.", retry: false });
      return;
    }
    const ctl = new AbortController();
    setLoad({ state: "loading" });
    fetch(`/api/precedent?token=${encodeURIComponent(token)}`, { signal: ctl.signal })
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (r.ok && j) {
          const body = j as PrecedentBody;
          const v = body.verdict;
          const top = v && v.confidence !== "none" ? [...v.bands].sort((a, b) => b.share - a.share)[0]!.band : null;
          addRecent({
            address: body.token.address,
            name: body.token.name || "Unnamed token",
            symbol: body.token.symbol,
            line: top ? `${v!.headline} within 2 days` : "Safety checks only, no forecast",
            band: top,
            at: Date.now(),
          });
          return setLoad({ state: "done", body });
        }
        setLoad({ state: "error", message: j?.message ?? "Precedent could not check this token just now. Try again in a minute.", retry: r.status >= 500, token: typeof j?.token === "string" ? j.token : undefined });
      })
      .catch((e) => {
        if (e.name !== "AbortError") setLoad({ state: "error", message: "Your connection dropped before the forecast arrived. Check your internet and try again.", retry: true });
      });
    return () => ctl.abort();
  }, [token, attempt]);

  if (load.state === "done") return <Result body={load.body} />;
  return (
    <main class="page">
      <h1 class="visually-hidden">{load.state === "loading" ? "Getting the forecast" : "No forecast this time"}</h1>
      <Search initial={token} busy={load.state === "loading"} />
      {load.state === "loading" ? (
        <LoadingForecast />
      ) : (
        <Notice level="danger" icon="danger" head="No forecast this time" alert>
          <p>{load.message}</p>
          {load.token && <p><a class="button is-quiet" href={`/t/${load.token}`} onClick={(e) => { e.preventDefault(); navigate(`/t/${load.token}`); }}>Check that token</a></p>}
          {load.retry && <p><button class="button is-quiet" type="button" onClick={() => setAttempt((a) => a + 1)}>Try again</button></p>}
        </Notice>
      )}
    </main>
  );
}

function App() {
  const route = useRoute();
  return (
    <>
      <a class="skip" href="#main-content">Skip to the content</a>
      <Nav />
      <div id="main-content" tabIndex={-1}>
        {route.page === "home" && <Home />}
        {route.page === "example" && <Result body={EXAMPLE.body} savedAt={EXAMPLE.savedAt} />}
        {route.page === "token" && <Live key={route.token} token={route.token} />}
        {route.page === "wallet" && <WalletPage />}
        {route.page === "missing" && (
          <main class="page">
            <h1 class="visually-hidden">There is no page here</h1>
            <Notice level="unknown" icon="info" head="There is no page here">
              <p><a href="/" onClick={(e) => { e.preventDefault(); navigate("/"); }}>Go to the start</a> and paste a token address.</p>
            </Notice>
          </main>
        )}
      </div>
      <Footer />
    </>
  );
}

render(<App />, document.getElementById("app")!);
