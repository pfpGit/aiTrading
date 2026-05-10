const elements = {
  prompt: document.querySelector("#prompt"),
  industry: document.querySelector("#industry"),
  maxPe: document.querySelector("#maxPe"),
  minRoe: document.querySelector("#minRoe"),
  minTurnover: document.querySelector("#minTurnover"),
  sortBy: document.querySelector("#sortBy"),
  runSearch: document.querySelector("#runSearch"),
  reset: document.querySelector("#reset"),
  resultCount: document.querySelector("#resultCount"),
  sourceInfo: document.querySelector("#sourceInfo"),
  warnings: document.querySelector("#warnings"),
  chips: document.querySelector("#chips"),
  sortBar: document.querySelector("#sortBar"),
  results: document.querySelector("#results")
};

let sortState = { field: null, direction: "desc" };
let lastResults = [];

const SORT_COLUMNS = [
  { label: "股票名称", field: "name" },
  { label: "现价", field: "price" },
  { label: "今日涨幅", field: "changePct" },
  { label: "市盈率", field: "pe" },
  { label: "成交额", field: "turnover" },
  { label: "换手率", field: "turnoverRate" },
  { label: "量比", field: "volumeRatio" },
  { label: "60日涨幅", field: "change20d" }
];

async function runSearch() {
  setLoading(true);
  try {
    const response = await fetch("/api/stocks/filter", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        prompt: elements.prompt.value,
        formValues: {
          industry: elements.industry.value,
          maxPe: elements.maxPe.value,
          minRoe: elements.minRoe.value,
          minTurnover: elements.minTurnover.value
        },
        sortBy: elements.sortBy.value,
        forceRefresh: true
      })
    });

    if (!response.ok) {
      throw new Error("筛选接口请求失败");
    }

    const payload = await response.json();
    renderMeta(payload);
    renderCriteria(payload.chips);
    renderWarnings(payload.warnings || []);
    renderResults(payload.results);
  } catch (error) {
    elements.resultCount.textContent = "接口异常";
    elements.sourceInfo.textContent = "真实行情接口暂时不可用";
    elements.warnings.innerHTML = "";
    elements.chips.innerHTML = "";
    elements.results.innerHTML = `<div class="empty-state">无法获取真实行情数据，请检查网络或稍后重试。</div>`;
  } finally {
    setLoading(false);
  }
}

function renderMeta(payload) {
  const total = payload.total ?? 0;
  const sourceName =
    payload.source === "eastmoney"
      ? "东方财富实时行情"
      : payload.source === "eastmoney-cache"
        ? "东方财富真实行情快照"
        : payload.source === "unavailable"
          ? "真实行情源不可用"
        : "样例数据";
  const fetchedAt = payload.fetchedAt ? new Date(payload.fetchedAt).toLocaleString("zh-CN", { hour12: false }) : "未知时间";
  elements.sourceInfo.textContent = `${sourceName} · ${total} 只A股 · 更新于 ${fetchedAt}`;
}

function renderCriteria(chips) {
  elements.chips.innerHTML = chips.map((chip) => `<span class="chip">${chip}</span>`).join("");
}

function renderWarnings(warnings) {
  elements.warnings.innerHTML = warnings.map((item) => `<div class="warning">${item}</div>`).join("");
}

function renderResults(result) {
  lastResults = result;
  renderSortBar();
  const sorted = sortResults(result, sortState.field, sortState.direction);
  elements.resultCount.textContent = `${sorted.length} 只匹配`;
  if (!sorted.length) {
    elements.results.innerHTML = `<div class="empty-state">没有找到匹配股票，试着放宽估值、行业或成交额条件。</div>`;
    return;
  }

  elements.results.innerHTML = sorted
    .slice(0, 80)
    .map(
      (stock) => `
        <article class="stock-card">
          <div class="stock-name">
            <strong>${stock.name}</strong>
            <span>${stock.code} · ${stock.market}</span>
          </div>
          ${metric("现价", formatNumber(stock.price))}
          ${metric("今日", formatPct(stock.changePct), stock.changePct >= 0 ? "positive" : "negative")}
          ${metric("市盈率", formatNumber(stock.pe))}
          ${metric("成交额", `${formatNumber(stock.turnover)}亿`)}
          ${metric("换手率", formatPct(stock.turnoverRate))}
          ${metric("量比", formatNumber(stock.volumeRatio))}
          ${metric("60日", formatPct(stock.change20d), stock.change20d >= 0 ? "positive" : "negative")}
          <div class="tags">${stock.industries.map((tag) => `<span class="tag">${tag}</span>`).join("")}</div>
        </article>
      `
    )
    .join("");
}

function metric(label, value, tone = "") {
  return `
    <div class="metric ${tone}">
      <span>${label}</span>
      <strong>${value}</strong>
    </div>
  `;
}

function formatNumber(value) {
  return value === undefined || value === null ? "暂无" : String(value);
}

function formatPct(value) {
  return value === undefined || value === null ? "暂无" : `${value}%`;
}

function renderSortBar() {
  if (!lastResults.length) {
    elements.sortBar.innerHTML = "";
    return;
  }
  elements.sortBar.innerHTML = SORT_COLUMNS.map((col) => {
    const active = sortState.field === col.field ? " active" : "";
    const arrow = active ? (sortState.direction === "asc" ? " ↑" : " ↓") : "";
    return `<button class="sort-col${active}" data-field="${col.field}">${col.label}${arrow}</button>`;
  }).join("");

  elements.sortBar.querySelectorAll(".sort-col").forEach((btn) => {
    btn.addEventListener("click", () => {
      const field = btn.dataset.field;
      if (sortState.field === field) {
        sortState.direction = sortState.direction === "asc" ? "desc" : "asc";
      } else {
        sortState.field = field;
        sortState.direction = "asc";
      }
      renderResults(lastResults);
    });
  });
}

function sortResults(results, field, direction) {
  if (!field) return results;
  const sorted = [...results].sort((a, b) => {
    const aVal = a[field];
    const bVal = b[field];
    const aNull = aVal === undefined || aVal === null;
    const bNull = bVal === undefined || bVal === null;
    if (aNull && bNull) return 0;
    if (aNull) return 1;
    if (bNull) return -1;
    if (typeof aVal === "string") {
      return direction === "asc" ? aVal.localeCompare(bVal, "zh") : bVal.localeCompare(aVal, "zh");
    }
    return direction === "asc" ? aVal - bVal : bVal - aVal;
  });
  return sorted;
}

function setLoading(isLoading) {
  elements.runSearch.disabled = isLoading;
  elements.runSearch.textContent = isLoading ? "查询中..." : "查询真实数据";
}

elements.runSearch.addEventListener("click", runSearch);
elements.sortBy.addEventListener("change", runSearch);
elements.reset.addEventListener("click", () => {
  elements.prompt.value = "";
  elements.industry.value = "";
  elements.maxPe.value = "";
  elements.minRoe.value = "";
  elements.minTurnover.value = "";
  runSearch();
});

runSearch();
