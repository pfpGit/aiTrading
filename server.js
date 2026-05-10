import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { stocks } from "./src/data.js";
import { describeCriteria, filterStocks, parseQuery, removeUnsupportedCriteria } from "./src/filter.js";
import { fetchEastmoneyAshareStocks } from "./src/providers/eastmoney.js";

const root = process.cwd();
const port = Number(process.env.PORT || 5173);

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

function resolvePath(url) {
  const pathname = new URL(url, `http://localhost:${port}`).pathname;
  const requested = pathname === "/" ? "/index.html" : pathname;
  const safePath = normalize(requested).replace(/^(\.\.[/\\])+/, "");
  return join(root, "src", safePath);
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

async function loadStockUniverse(options = {}) {
  if (options.dataSource === "sample") {
    return {
      source: "sample",
      fetchedAt: new Date().toISOString(),
      stocks
    };
  }

  return fetchEastmoneyAshareStocks({
    cacheMs: options.forceRefresh ? 0 : undefined
  });
}

async function handleFilterRequest(req, res, options = {}) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  try {
    const body = await readJson(req);
    const universe = await (options.stockProvider ? options.stockProvider(body) : loadStockUniverse(body));
    const parsedCriteria = parseQuery(body.prompt, body.formValues || {});
    const unsupportedFields = universe.source === "eastmoney" ? ["roe"] : [];
    const { criteria, warnings } = removeUnsupportedCriteria(parsedCriteria, unsupportedFields);
    const results = filterStocks(universe.stocks, criteria, body.sortBy || "score");

    sendJson(res, 200, {
      criteria,
      chips: describeCriteria(criteria),
      warnings,
      results,
      source: universe.source,
      fetchedAt: universe.fetchedAt,
      total: universe.stocks.length
    });
  } catch (error) {
    sendJson(res, 200, {
      criteria: {},
      chips: [],
      warnings: [`真实行情源暂时不可用：${error.message || "未知错误"}。请稍后重试，或先运行 npm.cmd run refresh:data 刷新快照。`],
      results: [],
      source: "unavailable",
      fetchedAt: null,
      total: 0
    });
  }
}

export function createAppServer(options = {}) {
  return createServer(async (req, res) => {
    const pathname = new URL(req.url || "/", `http://localhost:${port}`).pathname;
    if (pathname === "/api/stocks/filter") {
      await handleFilterRequest(req, res, options);
      return;
    }

    try {
      const filePath = resolvePath(req.url || "/");
      const body = await readFile(filePath);
      res.writeHead(200, { "content-type": types[extname(filePath)] || "text/plain; charset=utf-8" });
      res.end(body);
    } catch {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("Not found");
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createAppServer().listen(port, () => {
    console.log(`A-share finder is running at http://localhost:${port}`);
  });
}
