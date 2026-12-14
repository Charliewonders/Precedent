# Precedent

**Every token has a precedent.** Paste a Solana token and see how tokens that looked just like it, at the same age, actually turned out.

Not another rug checker. A checker tells you what a token *can* do. Precedent shows you what the 60 tokens most like it *actually did* in the next 2 days, and lets you replay them hour by hour. The safety checks are there as supporting evidence, under the forecast.

Built for the Long Tail hackathon (CoinGecko API on Solana), Consumer Apps track. See [PLAN.md](PLAN.md).


**Live:** https://useprecedent.vercel.app (mirror for networks that block vercel.app: https://useprecedent.netlify.app)

## Screenshots

![Home: 100 real Solana tokens checked at 1 hour old, 90 wiped out 2 days later](docs/screenshots/1-home.png)

![Forecast: Elsa, 93% chance it is wiped out, based on its 60 closest lookalikes](docs/screenshots/2-forecast.png)

![Replay: the 60 lookalikes at hour 24 of the 2-day replay](docs/screenshots/3-replay.png)

![Safety checks read from CoinGecko and the Solana blockchain](docs/screenshots/4-safety-checks.png)

## Run it
The fastest way to try Precedent is the live site above. To run it yourself you need Node 22.6 or later (TypeScript runs natively).

### Quick start
```
git clone https://github.com/Charliewonders/Precedent.git
cd Precedent
npm install
npm test          # engine and client tests, no network needed
npm run dev       # open http://localhost:5173/example
```
`npm run dev` alone shows the saved Elsa example: the forecast, the replay and the safety checks, with no API key and no data download.

To check any token locally, add a small set of past tokens to compare against, then run the API next to the app:
```
npm run seed      # about 15 minutes on CoinGecko's free endpoint, under a minute with an API key
npm run api       # in a second terminal: http://localhost:8787
npm run dev       # open http://localhost:5173 and paste a Solana token address
```
`npm run seed` reads the 120 public pool addresses in `data/seed-pools.txt`, fetches each pool's first 3 days of prices from CoinGecko, and builds `data/corpus.json`. Prices are fetched on your machine rather than committed to the repo, because CoinGecko's API terms limit storing and sharing its data. With 120 tokens instead of the 45,000+ behind the live site, local forecasts find fewer lookalikes and often show low confidence, so use the live site to judge accuracy. Forecasts cover tokens in their first 36 hours; older tokens get the safety checks only.

### All commands
```
npm run seed      # small local dataset for a fresh clone (skips if data already exists)
npm run collect   # start logging new Solana pools (Ctrl+C to stop)
npm run corpus    # pack the price histories into data/corpus.json (needed by the API)
npm run api       # local API: http://localhost:8787/api/precedent?token=<mint>
npm run dev       # the web app on http://localhost:5173 (run the API too)
npm run build     # production build into dist/
npm run example   # rebuild the saved Elsa example and the 100-token hero
npm run refresh   # daily refresh: new pools, their price history, then the corpus
```

### Daily refresh
`npm run refresh` (scripts/refresh.ps1) lists new Solana pools, reads the price history of those old enough to have an outcome, and repacks `data/corpus.json`. It logs to `data/refresh.log` and resumes if stopped. A Windows task named "Precedent daily refresh" runs it at 03:00 each day on this computer (and later if the computer was off). It reads 10% of new pools, about 9,000 CoinGecko calls a day. To stop it: open Task Scheduler, find "Precedent daily refresh", and choose Disable.

The web app is Vite and Preact (about 20 KB of gzipped script). On Vercel, `api/precedent.ts` serves the API and `vercel.json` sends every other path to the app. `data/corpus.json` is built from CoinGecko data, so it is uploaded at deploy time and never committed; a fresh clone builds its own with `npm run seed`.

Copy `.env.example` to `.env` and paste your CoinGecko API key there to use the paid API. Without a key the collector uses CoinGecko's free public on-chain endpoint.

## How CoinGecko API is used
- `GET /onchain/networks/solana/new_pools`: every new Solana pool, logged at birth so tokens that later die are still counted.
- `GET /onchain/networks/solana/pools/multi/{addresses}`: each pool re-checked at 1 h, 6 h, 24 h, 72 h and 7 days to learn what happened.
- `GET /onchain/networks/solana/tokens/{address}/pools`: the pools for a token someone pastes in; the deepest one is compared, the oldest gives the token's age.
- `GET /onchain/networks/solana/tokens/{address}/info`: creator holding, top-10 holder share, honeypot flag and launchpad progress.

## How Solana is used
- Live checks read the token's mint account from Solana (`getAccountInfo`, jsonParsed): can more be minted, can holders be frozen, and Token-2022 powers such as a permanent delegate, transfer fees, transfer hooks and pausing.
- Wallet page (`/wallet`): connect Phantom, Solflare or Backpack to read a wallet's tokens on devnet, or paste any address to read it on mainnet (`getTokenAccountsByOwner`, SPL Token and Token-2022). Read only: nothing is signed or stored.
- Blink: `/api/actions/precedent?token=<mint>` is a Solana Action (spec 2.4) and `/actions.json` maps `/t/<mint>` links to it, so a shared Precedent link shows the verdict card in X posts and wallets. Its only button opens the full check; there is nothing to sign. The card picture (`/api/card`) draws the 60 lookalikes with the same marks as the app.
- Pasting a wallet or a token account instead of a token gets a plain answer, and a token account points to the token it holds.
- Regulated stablecoins (USDC, EURC, USDT, PYUSD, USDG) get issuer context, so their mint and freeze powers read as "take care" with the reason instead of as a scam alert.

Data by [CoinGecko API](https://www.coingecko.com/en/api).

This app describes what happened to similar tokens in the past. It is not financial advice.
