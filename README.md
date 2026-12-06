# Precedent

**Every token has a precedent.** Paste a Solana token and see how tokens that looked just like it, at the same age, actually turned out.

Work in progress for the Long Tail hackathon (CoinGecko API on Solana), Consumer Apps track. See [PLAN.md](PLAN.md).

## Run it
Node 22.6 or later (TypeScript runs natively).

```
npm install
npm test          # engine and client tests
npm run collect   # start logging new Solana pools (Ctrl+C to stop)
```

Copy `.env.example` to `.env` and paste your CoinGecko API key there to use the paid API. Without a key the collector uses CoinGecko's free public on-chain endpoint.

## How CoinGecko API is used
- `GET /onchain/networks/solana/new_pools`: every new Solana pool, logged at birth so tokens that later die are still counted.
- `GET /onchain/networks/solana/pools/multi/{addresses}`: each pool re-checked at 1 h, 6 h, 24 h, 72 h and 7 days to learn what happened.
- `GET /onchain/networks/solana/tokens/{address}/pools`: the pools for a token someone pastes in.

## How Solana is used
Planned: live token checks read from Solana (mint and freeze authority, top-holder share), a Solana Action (Blink) that shows the verdict in X posts, and wallet connect on devnet.

Data by [CoinGecko API](https://www.coingecko.com/en/api).

This app describes what happened to similar tokens in the past. It is not financial advice.
