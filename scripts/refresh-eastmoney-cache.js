import { fetchEastmoneyAshareStocks } from "../src/providers/eastmoney.js";

const result = await fetchEastmoneyAshareStocks({
  cacheMs: 0,
  allowSnapshot: false
});

console.log(`saved ${result.stocks.length} A-share quotes from ${result.source} at ${result.fetchedAt}`);
