import assert from "node:assert/strict";
import { clearEastmoneyCache, fetchEastmoneyAshareStocks } from "../src/providers/eastmoney.js";

clearEastmoneyCache();

const payload = {
  data: {
    diff: [
      {
        f2: 17.75,
        f3: 20.01,
        f6: 610451172.02,
        f8: 14.83,
        f9: 29.24,
        f10: 1.25,
        f12: "301028",
        f13: 0,
        f14: "鼎熔岩",
        f20: 6816881962,
        f21: 4407756804,
        f23: 3.98,
        f24: 15.33,
        f25: 21.74,
        f100: "通用设备"
      }
    ]
  }
};

const result = await fetchEastmoneyAshareStocks({
  cacheMs: 0,
  persistCache: false,
  pageSize: 100,
  fetchImpl: async () => ({
    ok: true,
    json: async () => payload
  })
});

assert.equal(result.source, "eastmoney");
assert.equal(result.stocks.length, 1);
assert.deepEqual(result.stocks[0], {
  code: "301028",
  name: "鼎熔岩",
  market: "创业板",
  industries: ["通用设备"],
  price: 17.75,
  changePct: 20.01,
  turnover: 6.1,
  turnoverRate: 14.83,
  volumeRatio: 1.25,
  pe: 29.24,
  pb: 3.98,
  marketCap: 68.17,
  floatMarketCap: 44.08,
  change20d: 15.33,
  changeYtd: 21.74,
  roe: null,
  revenueGrowth: null,
  source: "eastmoney"
});

console.log("eastmoney provider tests passed");
