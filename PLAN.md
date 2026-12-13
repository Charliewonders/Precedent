# Precedent: plan

**Every token has a precedent.** Paste a Solana token and see how tokens that looked just like it, at the same age, actually turned out. Built for the Long Tail hackathon (CoinGecko API on Solana), Consumer Apps track.

- Deadline: 15 Dec 2026, 23:59 UTC (Builder Kit; the listing shows no date, so treat 15 Dec 12:00 UTC as our own cut-off).
- Free Analyst key form closes 12 Dec 23:59 UTC. The owner pastes the key into `.env` themselves. Never commit it.
- Judged on: usefulness, CoinGecko data at work, end-to-end execution, Solana integration, design and demo (3 min). Track lens: a crypto newcomer can use it.

## The one idea
Every other checker says "this looks risky". Precedent gives the **base rate**: "Of 412 Solana tokens that looked like this at 3 hours old, 71% were wiped out within a week. 4 went up 5 times or more." Then it shows three real lookalikes with their charts. It describes what happened; it never says buy or sell.

## How it works
1. **Collector** (`scripts/collect.ts`). Logs new Solana pools from CoinGecko on-chain data (`/onchain/networks/solana/new_pools`), then re-snapshots each pool at 1 h, 6 h, 24 h, 72 h and 7 d (`/pools/multi`, 30 per call). Snapshots go to `data/*.jsonl`. Runs without a key on the public endpoint (10 pages max); with the Analyst key it reads all pages and can backfill older pools.
2. **Engine** (`src/engine`). Pure TypeScript, no network:
   - `parse.ts`: CoinGecko pool JSON to a clean snapshot.
   - `features.ts`: liquidity, turnover, buy share, traders, price move, FDV to liquidity, at a given age.
   - `outcome.ts`: what happened next, in five bands (wiped out, lost most, held, doubled, 5x or more). A drained pool counts as wiped out.
   - `match.ts`: nearest lookalikes at the nearest age checkpoint, robust scaling.
   - `summary.ts`: counts, shares, confidence and the plain-words sentence. Says "not enough lookalikes yet" instead of guessing.
3. **Live checks on Solana** (phase 2). Read the mint from Solana RPC: can more be minted, can your tokens be frozen, top-holder share. Each check shows an icon and words plus its source.
4. **Where people buy** (phase 3). A Solana Action (Blink) so the Precedent card shows inside X posts; wallet connect on devnet to scan held tokens.
5. **App** (phase 3). Weather-forecast style verdict, not a trader dashboard. Style page first for the owner's approval.

## Phases and dates
| Phase | Dates | Done means |
|---|---|---|
| 1 Engine + collector | 6-7 Dec | Engine tested, collector running, first commit |
| 2 API + Solana checks | 8-9 Dec | `/api/precedent?token=` returns verdict + checks from real data |
| 3 Style page, app, Blink, wallet | 9-11 Dec | Owner approves style; full flow on phone and desktop |
| 4 Analyst key, backfill, audit | 11-12 Dec | Bigger dataset; axe, Lighthouse, keyboard, errors |
| 5 Deploy, README, demo video | 13-14 Dec | Live URL (owner's yes), README sections, video under 3 min |
| Buffer | 15 Dec | Owner submits |

## Rules we follow
- CoinGecko attribution "Data by CoinGecko API" with link, on every screen that shows data.
- Solana devnet for any wallet transaction. Reads of mainnet token data are read-only.
- No keys in git. `.env` is ignored; `.env.example` lists names only.
- Commits use the noreply author set in this repo's local config.
- Design: no Inter, Instrument Serif, Geist or monospace; weights 400 and 700; four type sizes as tokens; no em dashes, pills, dividers or gradients; one 8px radius; targets 44px or more; status pairs an icon with words; motion only in the hero unless the owner approves.
- Copy never says buy, sell, safe or guaranteed. It reports what happened to lookalikes.

## Risks
| Risk | Plan |
|---|---|
| Too little history by 15 Dec | Start collecting on 6 Dec; backfill with the Analyst key (all pages + OHLCV); show confidence and refuse to guess when lookalikes are few |
| Survivor bias (dead tokens vanish from lists) | We log pools at birth, before they die, so the dead stay counted |
| Collector stops when the laptop sleeps | Move it to a scheduled GitHub Action once the public repo exists (owner's yes) |
| Sounds like financial advice | Descriptive wording only, plus a short "what this is not" note |
| Rate limits (public endpoint ~30 calls/min) | Collector paces itself and backs off on 429 |

## Progress
- 6 Dec, phase 1 (e419bac): engine, CoinGecko client, collector. Collector running on the owner's Analyst key since 18:38 UTC.
- 6 Dec, phase 2: live checks (Solana mint account: mint and freeze authority, Token-2022 permanent delegate, transfer fee, hook, pause, default frozen; CoinGecko token info: creator holding, top-10 share, honeypot, launchpad), `handlePrecedent` API with honest fallbacks, local API `npm run api`. Tested on BONK, PYUSD and a fresh pump.fun token.

- 7 Dec, data: engine moved to CoinGecko price history (15-minute OHLCV). Backfill listed 131,438 new Solana pools (3 Dec 23:00 to 6 Dec) and read 24,295 histories (50% sample), 0 failures, about 31k API calls. Corpus: 43,036 precedents (1 h: 24,207; 6 h: 17,474; 24 h: 1,355).
- 7 Dec, backtest (train on older pools, test on newer, no peeking; docs/backtest-2026-12-07.json): about 92% of new tokens are wiped out or abandoned within 2 days. Lookalikes beat the base rate: skill 28% at 1 h, 35% at 6 h (Brier). Calibrated at the top (said 80-100%, actual 95%); over-cautious in the lower bands, where samples are small.
- 7 Dec, Gate B approved: design system, style page and screens (docs/GATE-B.md).
- 7 Dec, Gate C started: engine keeps each lookalike's hourly path for the 2-day replay (5402b82); the web app (ae4d4d5) has home, the saved Elsa example, live forecasts, loading and error states. Checked at 360 and 1280 px: no sideways scroll, every target 44 px or more, keyboard grid and replay work, no console errors. Vercel function and config added, not deployed.
- 8 Dec, Gate C features: wallet page (devnet connect, mainnet paste, read only), Blink (Solana Action, actions.json, card picture), wallet and token-account detection, stablecoin issuer context, Recent (last 5, this device only), daily refresh (Windows task, 03:00, 10% sample). 52 tests pass. All pages checked at 360 and 1280 px.
- 8 Dec, first daily refresh: corpus 43,036 -> 112,379 precedents (1 h: 45,599; 6 h: 40,521; 24 h: 26,259). Backtest re-run (docs/backtest-2026-12-08.json): the top band still holds (said 80-100%, actually 95.9% at 1 h, 96.7% at 6 h), but the edge over the plain base rate shrank: Brier skill 7.2% at 1 h, -2.1% at 6 h (was 28% and 35% on the smaller 7 Dec data). The low bands are badly over-hopeful at 6 h (said 12%, actually 71%, 41 tokens). Honest framing: Precedent's value is showing the base rate and the lookalikes' real paths, not beating the base rate. Fix candidates for Gate D: shrink low predictions toward the base rate, or hide percentages under 60% behind "most tokens like this are wiped out".
- 13 Dec, low-forecast fix: every forecast now blends 60 "typical" tokens at the usual rate for that age into the 60 lookalikes (src/engine/summary.ts PRIOR). A sweep of k 60/150 x prior 0-240 picked k 60, prior 60. Backtest (docs/backtest-2026-12-13.json): skill 11.5% at 1 h (was 7.2%), 13.0% at 6 h (was -2.1%). Said 80-100%: 1,795 tokens, predicted 93.5%, actual 95.2%. Said 60-80% at 1 h: predicted 72.8%, actual 73.1%. The grid still shows the real 60 lookalikes; a plain note explains when the number was pulled toward the usual rate. Remaining weak spot: 62 tokens at 6 h said 40-60%, actually 69%.

## Found along the way
- Examples in the "wiped" band are often abandoned tokens with little price change (nobody traded them). The UI must say "nobody traded it after ..." for those, not show "-3%".
- CoinGecko new_pools reaches only about 3 days back, about 20,000 pools a day. A daily backfill run catches everything; the live collector is optional.
- Free Solana RPC blocks `getTokenLargestAccounts` (429). Holder spread comes from CoinGecko token info instead, which also gives the creator's holding.
- Regulated stablecoins (PYUSD) rightly show mint, freeze and delegate powers. Phase 3 should add context for verified issuers so the card does not read like a scam alert.
- Next big win: backfill. With the Analyst key, pull older new_pools pages and pool OHLCV to rebuild what happened to thousands of past launches, so verdicts have real numbers before 15 Dec.

## Decisions waiting on the owner
- Creating the public GitHub repo. (The daily refresh runs on this computer, not in GitHub.)
- Production deploy.
