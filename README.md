# Precedent

**Every token has a precedent.** Paste a Solana token and see how tokens that looked just like it, at the same age, actually turned out.

Work in progress for the Long Tail hackathon (CoinGecko API on Solana), Consumer Apps track. See [PLAN.md](PLAN.md).

## Run it
Node 22.6 or later (TypeScript runs natively).

```
npm install
npm test          # engine and client tests
npm run collect   # start logging new Solana pools (Ctrl+C to stop)
npm run corpus    # pack the price histories into data/corpus.json (needed by the API)
npm run api       # local API: http://localhost:8787/api/precedent?token=<mint>
npm run dev       # the web app on http://localhost:5173 (run the API too)
npm run build     # production build into dist/
npm run example   # rebuild the saved Elsa example and the 100-token hero
```

The web app is Vite and Preact (about 20 KB of gzipped script). On Vercel, `api/precedent.ts` serves the API and `vercel.json` sends every other path to the app. `data/corpus.json` is built from CoinGecko data, so it is uploaded at deploy time and never committed.

Copy `.env.example` to `.env` and paste your CoinGecko API key there to use the paid API. Without a key the collector uses CoinGecko's free public on-chain endpoint.

## How CoinGecko API is used
- `GET /onchain/networks/solana/new_pools`: every new Solana pool, logged at birth so tokens that later die are still counted.
- `GET /onchain/networks/solana/pools/multi/{addresses}`: each pool re-checked at 1 h, 6 h, 24 h, 72 h and 7 days to learn what happened.
- `GET /onchain/networks/solana/tokens/{address}/pools`: the pools for a token someone pastes in; the deepest one is compared, the oldest gives the token's age.
- `GET /onchain/networks/solana/tokens/{address}/info`: creator holding, top-10 holder share, honeypot flag and launchpad progress.

## How Solana is used
- Live checks read the token's mint account from Solana (`getAccountInfo`, jsonParsed): can more be minted, can holders be frozen, and Token-2022 powers such as a permanent delegate, transfer fees, transfer hooks and pausing.
- Planned: a Solana Action (Blink) that shows the verdict in X posts, and wallet connect on devnet.

Data by [CoinGecko API](https://www.coingecko.com/en/api).

This app describes what happened to similar tokens in the past. It is not financial advice.
