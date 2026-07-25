# Recon

**Live**: [recon-nu-eight.vercel.app](https://recon-nu-eight.vercel.app/)

Recon is a research assistant that sits in front of a Polymarket market. Before committing capital, Recon surfaces current, relevant sources on the underlying question, generates an AI summary of what those sources say, and explicitly says when evidence is too thin to support a conclusion. Free, no account or wallet required.

## Problem

Prediction markets ask a specific, time-sensitive question, but the market page itself gives you nothing beyond a price and a resolution rule — no current news, no sense of whether the situation has actually moved recently, nothing to tell a casual bettor apart from someone who's actually done the reading. For a headline race (a presidential election) that's less of an issue — mainstream coverage is everywhere. For the hundreds of smaller, local, or niche markets that make up most of Polymarket's volume, there's often no research tooling at all, and manually searching news per-market before every bet doesn't scale.

## Solution

Recon automates that research step per market: pull current sources, extract discrete claims, check them against each other for contradictions, and produce a plain-language summary with source attribution — refusing to produce one at all if there isn't enough current material to support it.

## How it works

1. Browse every live Polymarket market — filter pills are computed live from whatever tags are actually trending in the current batch (never a hardcoded category list), or open a market directly.
2. **Recon Sources** resolves current material on the market's question — API-Football for sports (injuries, head-to-head, fixtures), Exa news search for everything else — and returns a free preview: source count plus a Sufficient/Inconclusive state.
3. **Recon Digest** — one click, no payment, no wallet: a plain-language summary, per-claim source attribution, cross-source contradiction flags, and "Recon's read" — an AI-derived outcome lean with a confidence level, always paired with a hardcoded "not financial advice" disclaimer. This isn't instant — it's several sequential Claude calls run fresh on first request, so expect at least ~30 seconds (longer for a market with a lot of source material). Once computed it's cached, so revisiting the same market is fast.

## Stack

- Next.js 16 (App Router, Turbopack), Tailwind v4
- Claude (Anthropic API) for claim extraction, consistency checking, summarization, and the outcome lean
- API-Football (sports), Exa news search (everything else)
- Polymarket's public CLOB REST API, read-only
- Upstash Redis for a Digest/sources cache that survives serverless invocations (optional — falls back to a local disk cache without it)

## Getting started

```shell
npm install
cp .env.local.example .env.local   # then fill in the values below
npm run dev
```

Open http://localhost:3000.

## Environment variables

| Variable | Where it comes from |
|---|---|
| `API_FOOTBALL_KEY` | https://www.api-football.com — free tier, 100 req/day |
| `EXA_API_KEY` | https://exa.ai — free tier, 1,000 req/month |
| `ANTHROPIC_API_KEY` | Anthropic Console — server-side only, powers Recon Digest |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | Optional. Upstash Redis (e.g. via Vercel's marketplace integration — auto-injected once connected). Without these, caching falls back to a local-disk cache that only helps `next dev`, not a real serverless deployment |

## Commands

```shell
npx tsc --noEmit   # typecheck
npx next build     # production build
npm run dev        # dev server (Turbopack)
```

## Notable implementation details worth knowing before changing things

- `lib/polymarket/client.ts` talks to Polymarket's CLOB REST endpoints with a plain `fetch()` and its own retry/timeout wrapper, not the `@polymarket/clob-client-v2` SDK — that SDK was dropped after it silently swallowed a real connection failure into a resolved value shaped like valid data.
- `lib/net.ts` sets Node's DNS resolution to prefer IPv4 (`dns.setDefaultResultOrder`) process-wide. Some sandboxed/dev environments have an unreliable outbound IPv6 route; Node's fetch tries IPv6 first by default and can hang or fail outright when it's down, while tools like `curl` (which prefer IPv4) don't show the problem. Every external HTTP call in this app (Polymarket, Exa, API-Football, Anthropic) goes through this fix. This is a process-wide setting — it needs an actual dev-server restart to take effect if changed, not just a file save.
- `lib/anthropicClient.ts` is a single shared, hardened Claude client used by every Digest step (classification, claim extraction + consistency check combined, summary, leaning) instead of a separate instance per step. `describeAnthropicError()` there distinguishes a real "out of API credits" failure from a generic connection error, since the two look similar otherwise but mean very different things. `lib/digest/extractClaimsAndConsistency.ts` merges what used to be two sequential Claude calls into one — the Digest pipeline is 3 sequential hops (classify → extract claims + check consistency → summary/leaning in parallel), not 4, both for speed and to stay well under the `maxDuration` below.
- Caching (`lib/cache.ts`) checks an in-memory `Map` first (fast path within a single warm instance), then falls through to whichever persistent backend is configured: Upstash Redis if `KV_REST_API_URL`/`KV_REST_API_TOKEN` are set (the only option that actually persists across serverless invocations — this is what production should use), otherwise a JSON file per key under `.cache/` (gitignored; local-dev convenience only, so a `next dev` restart doesn't throw away an already-computed Digest — a fresh one costs several real Claude API calls). Current TTLs: market data 1 hour, sources 30 minutes, full Digest (including "Recon's read") 2 hours — deliberately generous, since news/market sentiment doesn't meaningfully shift minute-to-minute and recomputing is the expensive part.
- `app/api/digest/route.ts` sets `export const maxDuration = 60` — a fresh Digest chains a few sequential Claude calls that can legitimately take longer than a serverless platform's default execution timeout for a content-heavy market. 60s is Vercel Hobby's ceiling; raise it if deployed on a plan that allows more.
- Any page using `useSearchParams()` (currently `app/markets/page.tsx`, for the footer's category deep-links) must wrap the component that calls it in a `<Suspense>` boundary, or the production build fails with "should be wrapped in a suspense boundary." A local `npx next build` did **not** catch this — only Vercel's actual build did — so don't trust a clean local build alone as proof this is fine if you add another `useSearchParams()` call elsewhere.

## History

This project originally shipped with a Monad-testnet onchain payment gate (a Privy embedded wallet + a Solidity contract charging a small MON fee per market unlock) as its entry for the Monad Spark hackathon. That entire onchain layer — the wallet connection, the payment flow, the `contracts/` Foundry project, "My Sessions" — has since been removed; Recon is now fully free and open, no wallet or account needed. That earlier version is preserved on the `version-zero` branch if it's ever useful for reference.
