# Precedent: Gate A (strategy, users, flows, wireframes)

Status: **approved by the owner on 6 Dec 2026, with the recommended picks for D1 to D5.**
Date: 6 Dec 2026. Deadline: 15 Dec 2026, 23:59 UTC (our own cut-off: 15 Dec 12:00 UTC).

## How the master brief applies here
The brief has 13 gated phases. Nine days and one owner cannot run all 13 in full, so they are merged into five gates. Every gate keeps the brief's report format and ends with "Ready for approval?".

| Gate | Brief phases | What you approve | Target date |
|---|---|---|---|
| A | 1 Strategy, 2 IA and flows | This document and the wireframes | 7 Dec |
| B | 3 Design system, 4 Content | Style page: tokens, components, key screens at 360 and 1280 px, copy deck | 9 Dec |
| C | 5 Architecture, 6 Build | Each slice with screenshots and tests | 9-12 Dec |
| D | 7 UX, 8 Performance, 9 Security, 10 SEO, 12 QA | Audit report with measurements | 13 Dec |
| E | 13 Launch, 11 Analytics | Live URL (your yes), README, demo video | 14 Dec |

Scaled down, on purpose, with reasons:
- **No sign-up, accounts, payments or emails.** The product does not need them, and each one adds risk with no gain for judges.
- **Usability test:** 3 to 5 people you know, with a 5-task script I write, instead of recruited users. A SUS score from 5 friends is a signal, not proof, and we will say so.
- **Legal:** a plain "This is not financial advice" note and a short privacy note that matches what the app really does. Flagged for review by a qualified person before any real launch. Not presented as final.
- **Analytics:** none that tracks people. The server counts checks and errors only (no IP addresses, no wallet addresses stored). See decision D4.

One thing to be open about: the engine and API (commits e419bac, 3312b87) were built after you approved the idea and the name, before this brief arrived. They have no screens, so nothing they do limits the design. If Gate A changes what the product must do, I change the engine.

## Section 0: project brief (filled in from what you told me; [ASK] items need your answer)
- **Name and promise:** Precedent. "Every token has a precedent. See how tokens like this one actually turned out."
- **Users:** crypto newcomers and casual buyers of new Solana tokens; English; phone first (most token buying starts from a link on X or Telegram), desktop second.
- **Problem:** people buy new tokens on hype with no idea how often tokens like it fail. Most do.
- **Business model:** none during the hackathon; free. [ASK D1: is a later business model needed in the pitch?]
- **Success metrics:** see below.
- **Competitors to learn from, never copy:** RugCheck, Bubblemaps, DEX Screener, GeckoTerminal's own GT Score, Phantom's token warnings. All show flags or charts. None shows base rates (what happened to lookalikes).
- **Brand:** none yet. Proposed at Gate B, waiting for approval.
- **Stack (to confirm, D2):** TypeScript; Vite + Preact for the app (small and fast); serverless functions for the API; no database (the dataset is a file built from the collector); hosting on Vercel's free plan so it cannot use up Hushlot's Netlify credits.
- **Constraints:** free tools only; no keys in git; devnet only for wallet transactions; you approve every production deploy; Bridgely design rules (no Inter, Instrument Serif, Geist or monospace; weights 400 and 700; four type sizes; no em dashes, pills, dividers or gradients; one 8 px radius; 44 px targets; status = icon + words; motion only in the hero unless approved).
- **Must never happen:** the app telling anyone to buy or sell; a number shown without its sample size; a claim without a source; your key exposed.

## Phase 1: strategy

### The product, challenged
- **Who exactly:** someone holding a token address from a post, a friend or a launchpad, about to spend $10 to $500, often on a phone, within minutes.
- **What they do today:** trust the post, check the chart on DEX Screener, maybe paste into RugCheck and see red/green flags they do not fully understand, then buy anyway.
- **Why they would switch:** one sentence they understand ("7 in 10 tokens like this were wiped out within 3 days"), backed by real tokens they can tap. Faster and plainer than anything they use now.
- **Why they would leave:** if the numbers feel made up, if it says "not enough data" too often, if it is slow, or if it lectures them.
- **Hard truth:** the people most at risk often do not want to be told. So the tone is a weather forecast, not a warning: it informs and lets them decide.

### Personas (all ASSUMPTIONS, not research; to be checked in the Gate D usability test)
1. **Ade, the newcomer.** 24, Lagos, mid-range Android, bought crypto twice. Saw a token on X with "100x" in the post. Goal: not lose his $40. Frustration: every tool is full of jargon. Tech comfort: medium.
2. **Maya, the casual trader.** 31, Manila, trades meme coins a few times a week on Phantom. Goal: a fast second opinion without leaving X. Frustration: scam checkers say "low risk" on tokens that die anyway. Tech comfort: high.
3. **Tom, the helper.** 45, London, the friend people ask "is this legit?". Goal: send one link that explains it better than he can. Frustration: screenshots of charts convince nobody. Tech comfort: medium.

Also in the room: **judges and investors.** They decide in 3 minutes of video. They need to see the aha, the data behind it, and Solana at work.

### Top 5 jobs to be done
1. "Before I buy this token, tell me how tokens like it usually end, in words I understand."
2. "Show me real examples, so I can believe the number."
3. "Tell me if the token itself has traps (can it be minted, frozen, drained)."
4. "Let me check without leaving X or my wallet." (Blink, wallet scan)
5. "Let me send this to a friend in one link." (shareable result URL)

### Value, aha moment and the shortest path
- **Value proposition:** the base rate for any young Solana token, from real CoinGecko history, in one plain sentence, in under 10 seconds.
- **Aha moment:** the Precedent card appears: "Of 412 tokens like this at 3 hours old, 71% were wiped out within a week. 4 went up 5 times or more." Then three real lookalikes.
- **Shortest path:** land, paste (or tap a sample), see the card. Two actions. Target: first value under 30 seconds for a new visitor, under 60 at worst.

### Risks and assumptions, ranked by impact, with the cheapest test
| # | Risk or assumption | Impact | Cheapest test | When |
|---|---|---|---|---|
| 1 | Too few past tokens with known outcomes by 15 Dec, so most answers say "not enough yet" | Fatal | Backfill with the Analyst key (older pages + price history); count precedents per age every day | Start 7 Dec |
| 2 | Lookalikes do not predict better than "most tokens die" | High | Backtest: hide the last 2 days, predict them, compare with the overall rate; publish the result on the method page | 10 Dec |
| 3 | People read it as advice | High | Wording rules + test sentence with 3 people: "what is this telling you to do?" | Gate B |
| 4 | Blinks only unfurl on X for actions in Dialect's registry | Medium | Build the Action; test via dial.to (works without registry); apply to the registry early; fall back to a shareable link | 11 Dec |
| 5 | CoinGecko or Solana RPC slow or down during judging | Medium | Cache results per token for 5 min; honest error states; graceful partial results (already built) | Gate C |
| 6 | Survivor bias in the dataset | Medium | Already handled: we log tokens at birth, before they die | Done |
| 7 | Stablecoins like PYUSD look like scams (issuer powers are real) | Low | Add issuer context for CoinGecko-verified tokens | Gate C |

### Success metrics (hackathon versions I can measure and show you)
| Metric | Target | How measured |
|---|---|---|
| Time to first verdict for a new visitor | 30 s or less | Timed walkthrough, recorded in Gate D |
| Valid addresses that get a full answer | 95% or more | Server counts (answer vs error), no personal data |
| API response, 95th percentile | 3 s or less | Server timing log |
| Precedents with outcomes in the dataset | 5,000 or more by 14 Dec | `/api/stats` |
| Lighthouse mobile | Perf 90+, A11y 100, BP 95+, SEO 95+ | Lighthouse report in Gate D |

Events (anonymous counts only): page view, check started, check answered (with confidence: none/low/good), check failed (reason), sample used, share link copied, Blink viewed, wallet scan started.

## Phase 2: information architecture and flows

### Sitemap (each page has one job)
| URL | Job |
|---|---|
| `/` | Paste a token, get the verdict. Home and check are the same page. |
| `/t/{token}` | The result for one token. Shareable. Same layout as the home result. |
| `/wallet` | Connect a devnet wallet and see a verdict line for each token held. |
| `/method` | How it works, the live dataset size, the backtest, the limits, attribution, "not advice". |
| `/api/actions/precedent` | The Solana Action behind the Blink (no page; JSON for wallets and X). |
| Any other URL | Branded 404 with the paste box. |

Navigation (3 items): **Check a token**, **Your wallet**, **How it works**. Footer: Data by CoinGecko API (link), Not financial advice, GitHub.

Names, one per concept: "token" (never coin, asset, mint), "lookalikes" (tokens that looked like this one at the same age), "wiped out", "lost most", "held", "doubled", "went up 5 times or more". "Check" is the verb.

### Core flows

**F1. First visit to first value (the main flow)**
1. Lands on `/`. Sees the promise, one paste field, one button, and "Try an example" with three sample tokens (labeled Sample).
2. Pastes an address or taps a sample. Decision: valid address? No: inline error under the field, text kept. Yes: button shows "Checking...", URL becomes `/t/{token}` so it can be shared and reloaded.
3. Loading: skeleton in the exact shape of the card (no layout shift). If over 3 s: "Still reading Solana and CoinGecko..."
4. Result: token header, Precedent card, three lookalikes, checks, "what this is not". Focus moves to the card heading; a screen reader hears the headline.
5. Next: "Check another token" (back to the field) or "Copy link".

**F2. Shared link / return visit:** opens `/t/{token}` and checks it fresh; shows "Checked just now". Last 5 checked tokens kept on the device only (localStorage) as "Recent", with a clear button.

**F3. Blink on X:** someone posts the Blink URL. On X (or dial.to), the card shows the token, the headline sentence and "See full check", which opens `/t/{token}`. No transaction, nothing to sign.

**F4. Wallet scan (devnet):** `/wallet`, "Connect wallet" (Phantom or Solflare, devnet). Reads token balances (read only). Lists each token with its one-line verdict; tap for the full result. Empty wallet: "No tokens in this wallet on devnet yet." Disconnect is always visible. Nothing is signed.

**F5. Error recovery:** every error says what happened and what to do, and keeps the address in the field:
- Not a Solana address: "That does not look like a Solana token address. It should be 32 to 44 letters and numbers."
- Unknown to CoinGecko: "CoinGecko has no Solana trading data for this token yet. Very new tokens can take a few minutes to appear." + Try again.
- CoinGecko or Solana down: partial result where possible, "Part of this check could not run. Try again in a minute."
- Offline: "You are offline. Your last result is still shown."

(Sign-up, payment and support flows from the brief do not apply: there are no accounts or payments. Support is a GitHub issues link.)

### Every state of the result
| State | What shows |
|---|---|
| Loading | Card-shaped skeleton; "Checking..." on the button; button disabled to stop double submits |
| Good confidence | Headline, sentence, outcome bar, "Based on N lookalikes" with a check icon + "Good evidence" |
| Low confidence | Same, plus a caution icon + "Few close lookalikes, treat as a rough guide" |
| Not enough lookalikes | Info icon + "Not enough lookalikes yet", how many we have, checks still shown |
| Token older than 4 days | Note: "Precedent compares tokens in their first 4 days..." checks shown |
| No pool | "No trading pool yet, so nothing to compare." checks shown |
| Not found / invalid / down / offline | As in F5 |

### Wireframes
Low fidelity, grey boxes, real copy, mobile first: `docs/wireframes.html`. Screenshots at 360 px and 1280 px: `docs/wireframes-360.png`, `docs/wireframes-1280.png`.

### Cognitive walkthrough (F1)
| Step | Will they know what to do? | See the control? | Link it to their goal? | Understand the feedback? |
|---|---|---|---|---|
| Land | Yes: one field, label "Paste a Solana token address" | Yes, above the fold at 360 px | Yes: promise says "before you buy" | n/a |
| Paste | Yes | Yes: one button "Check token" | Yes | Inline error if wrong |
| Wait | Yes | n/a | n/a | Fixed: skeleton + live "Checking..." status |
| Read | Mostly. **Fixed:** "base rate" never appears; plain sentence first, bar second | Yes | Yes | **Fixed:** every band has words, not only colour |
| Next | Yes: "Check another token", "Copy link" | Yes | Yes | "Link copied" with icon |

### Heuristic review (Nielsen's 10), findings fixed in the wireframes
| Heuristic | Finding | Severity | Fix |
|---|---|---|---|
| Visibility of status | Long checks feel stuck | 3 | Skeleton + status text after 3 s |
| Match with real world | "Liquidity", "FDV" are jargon | 3 | Plain labels: "Money in the trading pool", "Value if all tokens were sold at this price" |
| User control | No way back from a result | 2 | "Check another token" at top and bottom |
| Consistency | Same outcome named differently in places | 2 | One name per outcome (list above) |
| Error prevention | Users paste a wallet address instead of a token | 3 | Detect it and say "This looks like a wallet. Paste the token's address instead" (Gate C) |
| Recognition over recall | Users forget what they checked | 1 | "Recent" list on the device |
| Flexibility | Power users want raw numbers | 1 | "Show the numbers" disclosure under the card |
| Minimalist design | Too many checks at once | 2 | Danger and caution first; good checks collapsed to a count |
| Help with errors | Covered in F5 | 0 | n/a |
| Help and docs | Why trust the number? | 3 | "How we got this number" link to `/method` with the backtest |

## Pass/fail against the Gate A exit criteria
| Criterion | Result | Evidence |
|---|---|---|
| Problem, users, value, aha, metrics written | Pass | This document |
| Personas marked as assumptions | Pass | Persona section |
| Risks ranked with tests | Pass | Risk table |
| Sitemap with one job per page, nav 3 items | Pass | Sitemap |
| Flows with errors, empty and success states | Pass | F1 to F5, state table |
| Wireframes, mobile first, all key states, real copy | Pass | wireframes.html + screenshots |
| Cognitive walkthrough and heuristic review | Pass | Tables above |
| Owner approval | Pass | Approved 6 Dec 2026 with picks D1-D5 |

## Decisions needed from you
- **D1.** Pitch a business model later (for example, free checks plus paid alerts), or keep it free with no model? My pick: mention it in one line of the README, build nothing.
- **D2.** Stack: Vite + Preact, serverless API, no database, Vercel free plan. My pick: yes. It keeps Hushlot's Netlify credits safe.
- **D3.** Wallet scan on devnet: devnet tokens have no real trading history, so verdicts there will mostly say "no trading pool". My pick: keep the wallet connect for the Solana score, plus a "Check a mainnet address" box that reads balances only (no signing). Your call.
- **D4.** Analytics: anonymous server counts only, no tracking scripts, no cookie banner needed. My pick: yes.
- **D5.** Usability test: can you find 3 to 5 people (friends are fine) for 15 minutes each around 12-13 Dec?

Ready for approval? **Yes, from my side.**
