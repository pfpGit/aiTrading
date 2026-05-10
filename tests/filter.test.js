import assert from "node:assert/strict";
import { stocks } from "../src/data.js";
import { filterStocks, parseQuery } from "../src/filter.js";

const criteria = parseQuery("找市盈率低于25，ROE大于10%，近20日涨幅为正，成交额大于20亿的新能源或半导体股票");

assert.equal(criteria.maxPe, 25);
assert.equal(criteria.minRoe, 10);
assert.equal(criteria.minTurnover, 20);
assert.equal(criteria.minChange20d, 0);
assert.ok(criteria.industries.includes("新能源"));
assert.ok(criteria.industries.includes("半导体"));
assert.equal(criteria.minChangePct, undefined);

const result = filterStocks(stocks, criteria);
assert.deepEqual(
  result.map((stock) => stock.code),
  ["300750", "002594", "601012"]
);

const todayCriteria = parseQuery("找今天上涨，市盈率低于25，成交额大于20亿的新能源股票");
assert.equal(todayCriteria.minChangePct, 0);
assert.equal(todayCriteria.minChange20d, undefined);

const aliasResult = filterStocks(
  [
    { code: "1", name: "电池股", industries: ["电池"], pe: 12, turnover: 30, changePct: 1, change20d: 2 },
    { code: "2", name: "半导体股", industries: ["半导体"], pe: 12, turnover: 30, changePct: 1, change20d: 2 }
  ],
  todayCriteria
);
assert.deepEqual(
  aliasResult.map((stock) => stock.code),
  ["1"]
);

const bankCriteria = parseQuery("找ROE大于12%的银行股", { maxPe: "8" });
const banks = filterStocks(stocks, bankCriteria, "roe");
assert.deepEqual(
  banks.map((stock) => stock.code),
  ["600036"]
);

console.log("filter tests passed");
