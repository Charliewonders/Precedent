# Competitor scan, 13 Dec 2026

Sources:
- The Consumer Apps listing on Superteam Earn, read 13 Dec: 422 submissions, about 2.5 days left.
- Public GitHub repos that name the Long Tail hackathon, found through a Firecrawl developer search.

The submissions themselves are not public until judging, so this scan covers only entries whose authors published a repo.

## The obvious ideas in this track
The sponsor's own first idea is "Pre-swap token check": paste a token and get liquidity, pool age, mint and freeze authority, holder share and sell pressure, in plain words. Because the brief suggests it, many entrants will build it. Entries already public:

| Entry | Track | What it does |
|---|---|---|
| CheckFirst (hoasung01) | Consumer | Paste a token, get a plain-English safety verdict |
| Solana Rug Radar (Apihpih96) | AI Agents | 0 to 100 rug-risk score plus a CoinGecko memo |
| Tailcheck (Pritrj) | AI Agents | Due-diligence memo with every figure footnoted |
| Solana DD Agent (andrean9) | AI Agents | Due-diligence memo, score, wallet panel, hourly watchlist |
| Long Tail Agent (kangaroo97) | AI Agents | Calibrated probability model for established tokens; publishes that it has no proven skill |
| Oshi Scout (mashharuki) | Consumer | A character whose mood follows a token's data |
| Token Launch Radar (xiongxiongly) | Analytics | Tracks protocols that have no token yet |

## Crowding
- **Token safety checker: HIGH.** There are at least four public entries, the sponsor suggests it, and a large share of the 422 submissions is likely to be some form of it.
- **What happened to tokens like this one (base rates from lookalikes, replayed hour by hour): LOW.** No public entry compares a new token with past tokens of the same age and shows how they actually ended. The closest is kangaroo97: also honest about calibration, but it scores established tokens in another track, with no lookalikes and no replay.

## What this means for Precedent
The risk is being mistaken for checker number 50, because the result page also shows safety checks. The unique part is the grid of 60 lookalikes and the replay. Changes, in order of impact:

1. **First screen.** The home page leads with 100 real tokens and the line "2 days later, 90 were wiped out", and the result page leads with the forecast grid. Both already pass the 3-second test. Keep the safety checks below the forecast, never above it.
2. **The pitch says what it is not.** The README and the demo should open with "Not another rug checker. A checker tells you what a token can do. Precedent shows you what tokens like it actually did." The safety checks are supporting evidence, not the product.
3. **Honesty as an edge.** Low forecasts are too hopeful at 6 hours (see PLAN.md, 8 Dec). Pull them toward the base rate, or replace them with "most tokens like this are wiped out". Scorers with hand-set weights cannot show a tested calibration line; Precedent can.
4. **Re-scan** on 14 Dec, and again if the gallery opens before judging.
