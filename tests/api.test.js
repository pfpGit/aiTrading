import assert from "node:assert/strict";
import { createAppServer } from "../server.js";
import { stocks } from "../src/data.js";

const server = createAppServer({
  stockProvider: async () => ({
    source: "sample",
    fetchedAt: "2026-05-10T00:00:00.000Z",
    stocks
  })
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

try {
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/stocks/filter`, {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify({
      prompt: "找市盈率低于25，ROE大于10%，近20日涨幅为正，成交额大于20亿的新能源或半导体股票",
      sortBy: "score"
    })
  });

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.deepEqual(
    payload.results.map((stock) => stock.code),
    ["300750", "002594", "601012"]
  );
  assert.ok(payload.chips.includes("0 < 市盈率 ≤ 25"));
  assert.ok(payload.chips.includes("ROE ≥ 10%"));

  console.log("api tests passed");
} finally {
  await new Promise((resolve) => server.close(resolve));
}
