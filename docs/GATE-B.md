# Precedent: Gate B (design system, components, key screens, copy)

7 December 2026. Covers phases 3 and 4 of the master build brief. Nothing here is built into the app yet; Gate C does that, reusing these files as they are.

## What to open

| File | What it is |
| --- | --- |
| `docs/screens.html` | The key screens with real data. Buttons at the top switch between home, result, loading, too old, too few, bad address and CoinGecko down. |
| `docs/style.html` | The design system: colours, type, every button and field state, status lines, grid, lookalike item, notices. |
| `docs/gate-b/*.png` | Screenshots of all of the above at 360 px (phone) and 1280 px (laptop). |
| `src/ui/tokens.css`, `src/ui/components.css` | The tokens and components. The app will import these. |
| `docs/copy.json` | Every string in the product, plus the voice guide. |

## The idea in one line

A weather forecast for new Solana tokens. People already trust "70% chance of rain" without a lecture on meteorology. Precedent says "93% wiped out" the same way, then shows the 100 marks behind the number.

## Award-level pass (your bar: "world class, what an award-winning designer would do")

My honest verdict on the first version: it was clean, accessible and correct, about what a strong product team would ship. An awards jury would still have found it static. The odds were abstract ("1 in 100"), and there was nothing to touch. Here is what changed:

1. **Every mark is a real token.** The forecast grid now shows the 60 actual past tokens that looked like Elsa. Each one is a button. Tap or use the arrow keys to open its name, its real price path over 2 days, and one plain sentence about its fate. The open token starts on QUBITS: it showed 16 times its price an hour later, and then nobody ever traded it again. "A price nobody pays is not a price." 8 of the 60 lookalikes did this. It is the trap new buyers fall into, and no other tool shows it.
2. **Replay the 2 days.** A Play button and an hour slider replay what happened to the 60, hour by hour. At hour 12 there are 14 wiped out and 40 hollow squares that have stopped trading. By the end it is 56 wiped out, 3 lost, 1 held, exactly the verdict. It runs only when you press Play, so the motion rule still holds.
3. **The home page shows real tokens too.** The hero is 100 real tokens picked evenly from the 24,207 we checked (90 were wiped out), not a rounded statistic. "See an example" takes a first-time visitor to a real result in one tap, with no address needed.

**How I checked the data:** `npm run sample:detail` rebuilds the 60 lookalikes with the same engine call at the same moment as the saved result. It stops if the counts differ from the saved verdict. They match exactly (56, 3, 1), and all 60 replays end on the right outcome.

**Tested in the browser:**

- The arrow keys move between tokens and open them.
- Scrubbing shows the right counts at each hour.
- Play runs to the end and turns into "Replay again".
- No script errors.
- Every token button is 44 px or more, including 6 columns on a phone.

Screenshots of the replay at hours 12 and 26: `docs/gate-b/replay-hour12-1280.png` and `replay-hour26-1280.png`.

**Still honest weak points:** it has not been tried with a screen reader yet (that is in the Gate D audit). The grid has a spoken label, and each token says its name and outcome.

## Human touch (your hard rule: never generic)

**The "would a template make this?" test, on every element:**

| Element | Verdict | What it is now |
| --- | --- | --- |
| Forecast grid of 60 real tokens you can tap | passes | The signature: drawn from the product's own world, and no template has it |
| 2-day replay | passes | The memorable moment: watching the hollow squares appear as tokens stop trading |
| QUBITS: "A price nobody pays is not a price." | passes | Microcopy only this product could say |
| Home grid of 100 real tokens | passes | Real names behind every mark |
| "How it works" as three numbered columns | **failed** | Redrawn by hand: one ring (the token at 1 hour old), a hand-drawn arrow, Elsa's real 60 lookalikes as they looked then (all fine), another arrow, the same 60 two days later (56 wiped out). It tells the whole product in one picture, with real data. |
| Loading state with grey skeleton bars | **failed** | Now 60 dotted empty squares, the places the lookalikes will fill, with "--%" and "Looking through 24,207 past Solana tokens for the 60 that looked most like this one." |
| "Check token" button | **failed** | "Get the forecast". While it works, it says "Forecasting". |
| A smiley face I first drew for "your token" | **failed my own review** | It read as an emoji. Replaced with the token's own symbol (a ring) and a hand-written "1 hour old" label. |
| Safety checks, token header, footer | pass | Plain on purpose. They carry facts, and the grid carries the personality. |

**The human touch, stated:** a weather forecaster's voice, a visual language of storm-to-clear-sky shapes where every shape is a real token, hand-drawn arrows that are a little uneven on purpose, and one sentence people will remember: "A price nobody pays is not a price."

## Real data, nothing invented

The result screen is a live token checked on 7 Dec 2026: **Elsa (ELSA)**, 1.2 hours old, on PumpSwap, with $42,945 in its main pool. Of its 60 closest lookalikes, 56 were wiped out, 3 lost most of their value, 1 roughly held. The three example lookalikes, their price paths and the four safety checks are all real API output (`docs/sample-result.json`, made by `npm run sample`). The home grid uses the real base rate from 24,207 tokens. The confidence line uses the real backtest (said 80% or more, 95% were wiped out). Two state screens use made-up values, and both say so on the screen: the "too few" count of 12, and Bonk's age.

## What the best apps in the category do (checked 7 Dec 2026)

Your new rule asks for a Mobbin search before each design gate. Mobbin refused: "Mobbin MCP requires a paid plan." So I opened the category leaders' live pages for the same token, Elsa, and compared them with these screens:

- **RugCheck** (rugcheck.xyz/tokens/ESErY96e...kgxE): a dark page with a "Score 65, DANGER" dial, red and yellow striped risk tags, and a gambling ad that covers the phone screen.
- **GeckoTerminal** (geckoterminal.com, the Elsa/SOL pool on PumpSwap): very dense numbers, and a "Score 60" with no explanation.
- **DEX Screener** showed a bot check, so I skipped it. **Birdeye** loaded a blank page.

**What this proves for us:** two leading tools give the same token two different scores, 65 and 60. Neither says what usually happens next. That gap is exactly what Precedent fills, and it makes a strong line for the pitch.

**Three things they do better, now added:**

1. The token's picture, plus a copyable short address (ESEr...kgxE). Scam copies reuse famous names, so seeing the picture and address helps people check it is the right token.
2. The risks summed up at the top. A new line under the forecast reads "Safety checks: 1 warning, 3 fine" and jumps to the full list. On a phone, the warning used to sit below a long scroll.
3. A Share button, which Gate A flow F2 needs.

**A fact for the demo:** a few hours after our check, both tools show Elsa's pool liquidity at $0. Its lookalikes predicted that.

## Design system

**Colour.** Sky paper `#E8EEF3`, a slightly lighter card `#F3F6F9` (never pure white), and navy ink `#0F2233`. The outcome scale runs from storm to clear sky: wine (wiped out), ochre (lost), cloud grey (held), teal (doubled) and blue (up 5 times). Safety checks reuse the same colours, so the page speaks one colour language.

**Measured contrast** (WCAG, text on sky / on card): ink 13.8 / 14.9, muted 6.2 / 6.7, wiped 8.6 / 9.3, lost 4.9 / 5.3, held 4.7 / 5.1, doubled 5.5 / 5.9, moon 5.5 / 6.0. Every text colour passes AA (4.5). The deeper tint `#D5DFE8` fails for two colours, so it is used only for shapes, never behind text.

**Never colour alone.** Each outcome also has its own shape: square, falling triangle, ring, rising triangle, solid circle. Each safety check pairs an icon with words such as "Warning" or "Looks fine". A colour-blind user, or a grey printout, still reads everything.

**Type.** Archivo only (open licence, bundled in `src/ui/fonts`). Two weights: 400 and 700. Four sizes as tokens: 14, 17, 24, and 44 to 72 px. The font's width axis carries the voice: the forecast number is set at its widest, heads slightly wide, body at normal width.

**Shape and space.** One radius, 8 px. Space steps on a 4 px base: 4, 8, 12, 16, 24, 32, 48, 64. Touch targets are 44 px or more. No shadows, gradients, pills, dividers, all-caps labels or emoji.

**Motion.** Only one thing moves. The 100 marks fill in once, 12 ms apart, when a forecast appears. With "reduce motion" switched on, they appear at once. The loading skeleton does not shimmer.

## Components and their states

| Component | States shown |
| --- | --- |
| Button | default, hover, keyboard focus (3 px blue ring), pressed, loading ("Checking", stays filled), disabled (dashed outline, not faded), quiet |
| Address field | empty, filled, error (red 2 px border, icon and message tied to the field for screen readers), busy |
| 100-mark grid | static, filling (hero), reduced motion. It has a spoken label such as "93 in 100 wiped out, 5 in 100 lost..." |
| Legend | counts per 100, plus the raw count ("56 of 60") |
| Status line | warning, take care, looks fine, not known |
| Lookalike item | traded to the end, fell then stopped, stopped in the first hour. A dotted line shows "nobody traded it", so abandoned tokens never show a fake "-0%". |
| Notice | not known (too old, too few, no pool), error with a retry button |
| Skeleton | static blocks in the shape of the result |
| Token header | picture (or first letter if there is none), name, age and pool, copy-address button, Share |
| Check summary | one line under the forecast, linking to the checks |
| Nav, footer | wordmark, "How it works", CoinGecko attribution link, not-financial-advice line |

## Key screens

Home, result, loading, too old, too few, bad address and CoinGecko down, each at 360 and 1280 px. That is 14 screenshots, plus the style page at both widths.

## Copy

The voice is a calm weather forecaster. It gives the odds and how sure we are, with no hype, no slang and no emoji. When we don't know, it says so.

`npm run readability` checks all 62 strings. **The whole deck reads at grade 2.6** (target: 8 or lower). The hardest string was "CoinGecko has no Solana trading data for this token." (grade 8.9). It now reads "CoinGecko has no trades for this token on Solana.", changed in the API too. The check also fails the build on an em dash, crypto slang or emoji.

## Measurements

| Check | Result |
| --- | --- |
| Horizontal scroll at 360 and 1280 px, all 8 pages | none (scroll width equals the window width every time) |
| Controls under 44 px (buttons, fields, nav and footer links) | none found on any screen |
| Font actually loaded | yes, Archivo on every screen |
| Script errors in the browser | none |
| Text contrast | all at 4.7 or higher (AA needs 4.5) |
| Banned patterns (em dash, Inter, Geist, monospace, shadows, gradients, all caps, stray radii) | none found |
| Tests and typecheck | 40 of 40 pass, types clean |

Fixed while reviewing my own screenshots:

- Abandoned lookalikes drew as thin slivers. They now show a dotted "no trades" line to the 2-day mark.
- "1 hours" now reads "1 hour".
- The footer sat outside the page margin.
- On phones, the legend counts and lookalike cards wrapped badly.
- The placeholder was cut off.
- The loading button looked disabled.
- The font path was over Windows' 260-character limit, so the font is now bundled in the repo.

## Honest weak points

- **93% is the answer for almost every token.** About 92% of all new tokens get wiped out, so most results will look alike. The value is in the rare token whose lookalikes did better, and in the grid making 92 in 100 feel real. The demo should show one "held" or "doubled" token next to Elsa. I will look for one live during Gate C.
- **The detail sentence is long** (36 words, because it explains "wiped out" in brackets). The legend already explains it. I suggest dropping the brackets in Gate C; it is one line in `src/engine/outcome.ts`.
- **Lookalike names are joke tickers** (YMCMB, JORDGLOB). That is the real market. I would keep them, because they make the point.
- **Not yet checked with a screen reader** (NVDA). That is in the Gate D audits.

## Decisions for you

1. **Approve this look** (colours, Archivo, grid as the hero)? My pick: yes.
2. **Night theme:** skip it for the hackathon. One polished theme beats two rushed ones. My pick: skip.
3. **Hero motion:** keep the one grid fill as the only motion. My pick: yes, as built.
4. **Shorter detail sentence** (drop the bracket): my pick: yes.

Ready for approval?
