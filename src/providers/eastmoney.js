import { mkdir, readFile, writeFile } from "node:fs/promises";

const EASTMONEY_URL = "https://push2.eastmoney.com/api/qt/clist/get";
const CACHE_FILE = new URL("../../data/eastmoney-cache.json", import.meta.url);
const EASTMONEY_FIELDS = [
  "f2",
  "f3",
  "f6",
  "f8",
  "f9",
  "f10",
  "f12",
  "f13",
  "f14",
  "f20",
  "f21",
  "f23",
  "f24",
  "f25",
  "f100"
].join(",");

let cache = {
  fetchedAt: 0,
  stocks: []
};

export async function fetchEastmoneyAshareStocks(options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const cacheMs = options.cacheMs ?? 60_000;
  const now = Date.now();

  if (cache.stocks.length && now - cache.fetchedAt < cacheMs) {
    return {
      source: "eastmoney",
      fetchedAt: new Date(cache.fetchedAt).toISOString(),
      stocks: cache.stocks
    };
  }

  try {
    const pageSize = options.pageSize ?? 100;
    const batchSize = options.batchSize ?? 6;
    const firstPage = await fetchEastmoneyPage(fetchImpl, 1, pageSize, now);
    const total = Number(firstPage?.data?.total || 0);
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const restPayloads = [];
    const pages = Array.from({ length: pageCount - 1 }, (_, index) => index + 2);

    for (let index = 0; index < pages.length; index += batchSize) {
      const batch = pages.slice(index, index + batchSize);
      const payloads = await Promise.all(batch.map((page) => fetchEastmoneyPage(fetchImpl, page, pageSize, now)));
      restPayloads.push(...payloads);
    }
    const rows = [firstPage, ...restPayloads].flatMap((payload) => Object.values(payload?.data?.diff || {}));
    const stocks = rows.map(mapEastmoneyRow).filter(Boolean);

    cache = {
      fetchedAt: now,
      stocks
    };

    if (options.persistCache !== false) {
      await saveSnapshot(cache);
    }

    return {
      source: "eastmoney",
      fetchedAt: new Date(now).toISOString(),
      stocks
    };
  } catch (error) {
    if (options.allowSnapshot !== false) {
      const snapshot = await loadSnapshot();
      if (snapshot) {
        cache = snapshot;
        return {
          source: "eastmoney-cache",
          fetchedAt: new Date(snapshot.fetchedAt).toISOString(),
          stocks: snapshot.stocks
        };
      }
    }
    throw error;
  }
}

export function clearEastmoneyCache() {
  cache = {
    fetchedAt: 0,
    stocks: []
  };
}

async function fetchEastmoneyPage(fetchImpl, page, pageSize, timestamp) {
  const url = new URL(EASTMONEY_URL);
  url.search = new URLSearchParams({
    pn: String(page),
    pz: String(pageSize),
    po: "1",
    np: "1",
    ut: "bd1d9ddb04089700cf9c27f6f7426281",
    fltt: "2",
    invt: "2",
    fid: "f3",
    fs: "m:0+t:6,m:0+t:80,m:1+t:2,m:1+t:23",
    fields: EASTMONEY_FIELDS,
    _: String(timestamp)
  }).toString();

  const response = await fetchWithRetry(fetchImpl, url);

  if (!response.ok) {
    throw new Error(`Eastmoney request failed: ${response.status}`);
  }

  return response.json();
}

async function fetchWithRetry(fetchImpl, url) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        headers: {
          "user-agent": "Mozilla/5.0"
        }
      });
      if (response.ok) return response;
      lastError = new Error(`Eastmoney request failed: ${response.status}`);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

async function saveSnapshot(snapshot) {
  await mkdir(new URL("../../data/", import.meta.url), { recursive: true });
  await writeFile(CACHE_FILE, JSON.stringify(snapshot), "utf8");
}

async function loadSnapshot() {
  try {
    const raw = await readFile(CACHE_FILE, "utf8");
    const snapshot = JSON.parse(raw);
    if (!snapshot?.fetchedAt || !Array.isArray(snapshot.stocks)) return null;
    return snapshot;
  } catch {
    return null;
  }
}

function mapEastmoneyRow(row) {
  const code = String(row.f12 || "");
  const name = String(row.f14 || "");
  if (!code || !name) return null;

  return {
    code,
    name,
    market: resolveMarket(code, row.f13),
    industries: row.f100 ? [String(row.f100)] : [],
    price: numberOrNull(row.f2),
    changePct: numberOrNull(row.f3),
    turnover: yuanToYi(row.f6),
    turnoverRate: numberOrNull(row.f8),
    volumeRatio: numberOrNull(row.f10),
    pe: numberOrNull(row.f9),
    pb: numberOrNull(row.f23),
    marketCap: yuanToYi(row.f20),
    floatMarketCap: yuanToYi(row.f21),
    change20d: numberOrNull(row.f24),
    changeYtd: numberOrNull(row.f25),
    roe: null,
    revenueGrowth: null,
    source: "eastmoney"
  };
}

function resolveMarket(code, marketCode) {
  if (code.startsWith("688")) return "科创板";
  if (code.startsWith("300") || code.startsWith("301")) return "创业板";
  if (marketCode === 1 || code.startsWith("6")) return "沪市";
  return "深市";
}

function yuanToYi(value) {
  const number = numberOrNull(value);
  return number === null ? null : round(number / 100_000_000, 2);
}

function numberOrNull(value) {
  if (value === "-" || value === undefined || value === null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
