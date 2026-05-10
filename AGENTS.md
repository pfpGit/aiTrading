# AGENTS.md

This file provides guidance to the AI agent when working with code in this repository.

## Build & Run

- `npm.cmd run dev` — start dev server (Windows; `npm run dev` may fail depending on shell)
- `npm.cmd run refresh:data` — fetch live Eastmoney data and save to `data/eastmoney-cache.json`
- `npm test` — runs all three test files chained with `&&`

## Architecture

- Zero-dependency Node.js ESM project (`"type": "module"`). No build step, no bundler.
- `server.js` is the HTTP server. It serves static files from `src/` and the POST API at `/api/stocks/filter`.
- `src/data.js` is **sample-only** test fixture data. Real data comes from `src/providers/eastmoney.js`.
- Data flow: Eastmoney API → 60s in-memory cache → `data/eastmoney-cache.json` snapshot fallback when offline.

## Key Constraints

- Eastmoney API does **not** provide ROE or revenue growth. `mapEastmoneyRow` hardcodes `roe: null` and `revenueGrowth: null`. The filter layer strips ROE criteria with a warning when source is `"eastmoney"`. Do not add ROE-based filtering against live data.
- Industry matching uses alias expansion via `industryAliases` in `src/filter.js` — a keyword like "新能源" matches multiple raw industry strings.
- `pe` filter requires `value > 0` (filters out negative/zero PE); other numeric filters only require `value >= min`.

## Testing

- No test framework. Tests use `node:assert/strict` directly and `console.log("... passed")` on success.
- API test (`tests/api.test.js`) starts a real HTTP server on port 0, tests the endpoint, then closes it.
- Eastmoney test mocks `fetchImpl` — never hits the real API in tests.
