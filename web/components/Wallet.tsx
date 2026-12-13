/**
 * /wallet: see a one-line forecast for each token a wallet holds.
 * Connect reads the wallet's public address only. Nothing is signed or sent, and the
 * address is not stored. A connected wallet is read on devnet; any pasted address on mainnet.
 */
import { useEffect, useState } from "preact/hooks";
import type { PrecedentBody } from "../../src/api/precedent.ts";
import type { Cluster, WalletBody } from "../../src/api/wallet.ts";
import { shortAddress, type MarkState } from "../lib/words.ts";
import { Icon } from "./Icons.tsx";
import { TokenRows, type Row } from "./Lists.tsx";
import { BASE58, Notice } from "./Parts.tsx";

interface Provider {
  publicKey?: { toString(): string } | null;
  connect(): Promise<{ publicKey?: { toString(): string } } | void>;
  disconnect?(): Promise<void>;
}
type W = Window & { phantom?: { solana?: Provider & { isPhantom?: boolean } }; solflare?: Provider & { isSolflare?: boolean }; backpack?: Provider };

function wallets(): Array<{ name: string; provider: Provider }> {
  const w = window as W;
  const list: Array<{ name: string; provider: Provider }> = [];
  if (w.phantom?.solana?.isPhantom) list.push({ name: "Phantom", provider: w.phantom.solana });
  if (w.solflare?.isSolflare) list.push({ name: "Solflare", provider: w.solflare });
  if (w.backpack) list.push({ name: "Backpack", provider: w.backpack });
  return list;
}

const amountWords = (n: number) => `You hold ${n.toLocaleString("en-US", { maximumFractionDigits: n < 1 ? 6 : 2 })}`;

type Scan =
  | { state: "idle" }
  | { state: "reading"; address: string; cluster: Cluster }
  | { state: "error"; address: string; cluster: Cluster; message: string }
  | { state: "done"; body: WalletBody; rows: Row[]; checking: number };

export function WalletPage() {
  const [found, setFound] = useState<ReturnType<typeof wallets>>([]);
  const [connected, setConnected] = useState<{ name: string; provider: Provider; address: string } | null>(null);
  const [connectError, setConnectError] = useState("");
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState("");
  const [scan, setScan] = useState<Scan>({ state: "idle" });
  const [run, setRun] = useState<{ address: string; cluster: Cluster; n: number } | null>(null);

  useEffect(() => {
    document.title = "Your wallet: Precedent";
    // Wallet extensions inject a moment after load.
    setFound(wallets());
    const t = setTimeout(() => setFound(wallets()), 600);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!run) return;
    const ctl = new AbortController();
    const { address, cluster } = run;
    setScan({ state: "reading", address, cluster });
    (async () => {
      const r = await fetch(`/api/wallet?address=${encodeURIComponent(address)}&cluster=${cluster}`, { signal: ctl.signal });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j) return setScan({ state: "error", address, cluster, message: j?.message ?? "The wallet could not be read just now. Try again in a minute." });
      const body = j as WalletBody;
      const rows: Row[] = body.holdings.map((h) => ({
        address: h.mint,
        name: shortAddress(h.mint),
        line: cluster === "devnet" ? "Devnet test token: no trading history to compare" : "Checking...",
        band: null,
        meta: amountWords(h.amount),
      }));
      if (cluster === "devnet") return setScan({ state: "done", body, rows, checking: 0 });
      setScan({ state: "done", body, rows: [...rows], checking: rows.length });
      // One token at a time, so a wallet scan never floods CoinGecko.
      for (let i = 0; i < rows.length; i++) {
        let line = "Could not check this one. Select it to try again.";
        let band: MarkState | null = null;
        let name = rows[i]!.name;
        try {
          const pr = await fetch(`/api/precedent?token=${rows[i]!.address}`, { signal: ctl.signal });
          const p = (await pr.json().catch(() => null)) as (PrecedentBody & { message?: string }) | null;
          if (pr.ok && p) {
            name = p.token.symbol && p.token.symbol.toLowerCase() !== p.token.name.toLowerCase() ? `${p.token.name} ${p.token.symbol}` : p.token.name || name;
            const v = p.verdict;
            if (v && v.confidence !== "none") {
              band = [...v.bands].sort((a, b) => b.share - a.share)[0]!.band;
              line = `${v.headline} within 2 days`;
            } else line = p.issuer ? `Regulated stablecoin from ${p.issuer.issuer}` : "Safety checks only, no forecast";
          } else if (p?.message) line = p.message;
        } catch (e) {
          if ((e as Error).name === "AbortError") return;
        }
        rows[i] = { ...rows[i]!, name, line, band };
        setScan({ state: "done", body, rows: [...rows], checking: rows.length - i - 1 });
      }
    })().catch((e) => {
      if (e.name !== "AbortError") setScan({ state: "error", address, cluster, message: "Your connection dropped. Check your internet and try again." });
    });
    return () => ctl.abort();
  }, [run]);

  const read = (address: string, cluster: Cluster) => setRun({ address, cluster, n: (run?.n ?? 0) + 1 });

  async function connect(w: { name: string; provider: Provider }) {
    setConnectError("");
    try {
      const res = await w.provider.connect();
      const key = (res && res.publicKey) || w.provider.publicKey;
      if (!key) throw new Error("no key");
      const address = key.toString();
      setConnected({ ...w, address });
      read(address, "devnet");
    } catch {
      setConnectError(`${w.name} did not connect. If a window opened, choose Connect there, then try again.`);
    }
  }

  async function disconnect() {
    try {
      await connected?.provider.disconnect?.();
    } catch {
      // The wallet may already be disconnected.
    }
    setConnected(null);
    setRun(null);
    setScan({ state: "idle" });
  }

  function submit(e: Event) {
    e.preventDefault();
    const v = typed.trim();
    if (!BASE58.test(v)) return setTypedError("That does not look like a Solana wallet address. It should be 32 to 44 letters and numbers.");
    setTypedError("");
    read(v, "mainnet");
  }

  return (
    <main class="page wallet">
      <div class="stack" style="gap:var(--s-3)">
        <h1>Your wallet</h1>
        <p class="t-body">See a one-line forecast for each token in a wallet. Precedent only reads the wallet's public address. Nothing is signed, nothing is sent, and the address is not saved.</p>
      </div>

      <section class="stack wallet-box" aria-labelledby="connect-h" style="gap:var(--s-3)">
        <h2 id="connect-h" class="t-head">Connect a wallet on devnet</h2>
        {connected ? (
          <div class="stack" style="gap:var(--s-3)">
            <div class="status" data-level="good">
              <Icon name="good" label="Connected" />
              <p><span class="t-strong">{connected.name} connected:</span> {shortAddress(connected.address)}</p>
            </div>
            <div class="wallet-actions">
              <button class="button is-quiet" type="button" onClick={disconnect}>Disconnect</button>
              <button class="button is-quiet" type="button" onClick={() => read(connected.address, "mainnet")}>Read it on mainnet instead</button>
            </div>
          </div>
        ) : found.length ? (
          <div class="wallet-actions">
            {found.map((w) => (
              <button key={w.name} class="button" type="button" onClick={() => connect(w)}>Connect {w.name}</button>
            ))}
          </div>
        ) : (
          <p class="t-body">No Solana wallet was found in this browser. Install Phantom or Solflare, or paste an address below.</p>
        )}
        {connectError && <p class="field-msg" data-level="danger" role="alert"><Icon name="danger" /><span>{connectError}</span></p>}
        <p class="t-small">Devnet is Solana's test network. Tokens there have no real trading, so they get no forecast.</p>
      </section>

      <form class="stack wallet-box" onSubmit={submit} aria-labelledby="paste-h" style="gap:var(--s-3)" noValidate>
        <h2 id="paste-h" class="t-head">Or paste any wallet address</h2>
        <label class="label" for="wallet-input">Solana wallet address (mainnet, read only)</label>
        <div class="search-row">
          <input id="wallet-input" class="input" value={typed} onInput={(e) => setTyped((e.target as HTMLInputElement).value)} autocomplete="off" spellcheck={false} placeholder="Paste a wallet address" aria-invalid={typedError ? "true" : undefined} aria-describedby={typedError ? "wallet-error" : undefined} />
          <button class="button" type="submit">Read the wallet</button>
        </div>
        {typedError && <p id="wallet-error" class="field-msg" data-level="danger" role="alert"><Icon name="danger" /><span>{typedError}</span></p>}
      </form>

      <div aria-live="polite">
        {scan.state === "reading" && (
          <div class="status" data-level="unknown"><Icon name="loading" label="Reading" /><p>Reading the tokens in {shortAddress(scan.address)} on {scan.cluster}...</p></div>
        )}
        {scan.state === "error" && (
          <Notice level="danger" icon="danger" head="Could not read the wallet">
            <p>{scan.message}</p>
            <p><button class="button is-quiet" type="button" onClick={() => read(scan.address, scan.cluster)}>Try again</button></p>
          </Notice>
        )}
        {scan.state === "done" && (
          <section class="stack" style="gap:var(--s-3)" aria-labelledby="held-h">
            <h2 id="held-h" class="t-head">
              {scan.body.holdings.length ? `${(scan.body.holdings.length + scan.body.more).toLocaleString("en-US")} tokens in ${shortAddress(scan.body.address)} on ${scan.body.cluster}` : `No tokens in this wallet on ${scan.body.cluster} yet`}
            </h2>
            {scan.checking > 0 && <p class="t-small">Checking {scan.checking} more, one at a time…</p>}
            {scan.body.more > 0 && <p class="t-small">Showing the first {scan.body.holdings.length}. Paste any other token on the start page to check it.</p>}
            {scan.rows.length > 0 && <TokenRows rows={scan.rows} label="Tokens in this wallet" />}
          </section>
        )}
      </div>
    </main>
  );
}
