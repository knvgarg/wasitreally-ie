# WasItReally.ie — The Better Buy

A hackathon MVP for Dublin online shoppers. Enter or extract a deal, compare its claimed WAS price with seeded demo history, estimate landed cost, and prepare a factual CCPC report draft.

## Run locally

1. `npm install`
2. `cp .env.example .env.local` (AI extraction is optional; add `OPENAI_API_KEY` to enable it)
3. `npm run dev`

Open http://localhost:3000. Without an API key, use the manual entry flow. The verdict and complaint draft work without AI.

## Demo

Try “Auraluxe Studio Wireless Headphones”, WAS €129, now €79. Seed data records €89 on 9 November 2026, so the 30-day prior price is €89 and the real discount is about 11%. Change ship-from to United Kingdom and quantity to 2 to see estimated import charges.

## Price history sources

For pasted product URLs, the app asks the Internet Archive CDX API for captures since 1 August 2026, then checks up to 15 archived pages for a structured or visible price. It caches the result in memory for the lifetime of the server process. When fewer than two comparable prices are found, Amazon.co.uk URLs can use Keepa as the next source if `KEEPA_API_KEY` is configured; otherwise a confident match in the local seed JSON is used. The result labels the source and links each archived snapshot. A source that returns prices in another currency is not compared against the deal.

Keepa API access requires a Keepa subscription and API key. Amazon.co.uk is the only Keepa marketplace wired in this MVP; its Amazon price history only represents Amazon's own price, so it is applicable only when the offer is sold by Amazon itself, not a marketplace seller. Add `KEEPA_API_KEY` to `.env.local` to turn on the Keepa fallback. Wayback checks do not require a key. Neither source is guaranteed to have snapshots for every product.

## How it works

The product URL fills the title and retailer locally; the verdict uses historical prices from the sources above. A deterministic TypeScript rules function evaluates the 30-day prior price; the model does not decide the verdict. Do not interpret this as a legal finding. Import estimates are illustrative and exclude VAT.

Built with Next.js App Router, TypeScript, Tailwind, and OpenAI Node SDK. Codex was used to scaffold and implement this MVP.

Team: WasItReally.ie · Track: The Better Buy.
