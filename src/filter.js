const numberPattern = "(-?[0-9]+(?:\\.[0-9]+)?)";

const industryAliases = {
  新能源: ["新能源", "光伏设备", "能源金属", "电网设备", "风电设备", "电池"],
  新能源车: ["乘用车", "电池", "汽车零部件"],
  半导体: ["半导体", "元件", "光学光电子", "消费电子"],
  芯片: ["半导体", "元件", "消费电子"],
  银行: ["银行Ⅱ"],
  金融: ["银行Ⅱ", "证券Ⅱ", "保险Ⅱ", "多元金融"],
  白酒: ["白酒Ⅱ"],
  消费: ["白酒Ⅱ", "食品加工", "饮料乳品", "调味发酵品Ⅱ", "白色家电", "一般零售", "休闲食品"],
  医药: ["化学制药", "中药Ⅱ", "生物制品", "医疗器械", "医药商业"],
  汽车: ["乘用车", "商用车", "汽车零部件", "电池"]
};

const marketKeywords = {
  创业板: ["创业板"],
  科创板: ["科创板"],
  沪市: ["沪市"],
  深市: ["深市"],
  沪深: ["沪市", "深市"],
  主板: ["沪市", "深市"]
};

export function parseQuery(prompt, formValues = {}) {
  const text = normalizeText(prompt);
  const criteria = {
    industries: splitKeywords(formValues.industry),
    maxPe: toNumber(formValues.maxPe),
    minRoe: toNumber(formValues.minRoe),
    minTurnover: toNumber(formValues.minTurnover),
    markets: [],
    minChangePct: undefined,
    maxChangePct: undefined,
    minChange20d: undefined,
    excludeST: false
  };

  applyNumberRule(text, criteria, "maxPe", [
    `市盈率(?:低于|小于|少于|不高于|<=|<)${numberPattern}`,
    `pe(?:低于|小于|少于|不高于|<=|<)${numberPattern}`
  ]);
  applyNumberRule(text, criteria, "minRoe", [
    `roe(?:高于|大于|超过|不低于|>=|>)${numberPattern}%?`,
    `净资产收益率(?:高于|大于|超过|不低于|>=|>)${numberPattern}%?`
  ]);
  applyNumberRule(text, criteria, "minTurnover", [
    `成交额(?:高于|大于|超过|不低于|>=|>)${numberPattern}亿?`,
    `成交金额(?:高于|大于|超过|不低于|>=|>)${numberPattern}亿?`
  ]);

  if (/(近?20日|20天|一个月|近?60日|60天|两个月)/.test(text) && /(涨幅为正|上涨|走强|涨幅大于0|涨幅>0)/.test(text)) {
    criteria.minChange20d = 0;
  }

  // Parse changePct range: "今日涨幅0%-3%"
  const rangeMatch = text.match(new RegExp(`今日(?:涨幅|上涨|涨跌幅?|变化)${numberPattern}%?[-至到]${numberPattern}%?`, "i")) ||
    (!/(近?20日|20天|一个月|近?60日|60天|两个月)/.test(text) &&
     text.match(new RegExp(`(?:涨幅|上涨|涨跌幅?|变化)${numberPattern}%?[-至到]${numberPattern}%?`, "i")));
  if (rangeMatch) {
    criteria.minChangePct = Number(rangeMatch[1]);
    criteria.maxChangePct = Number(rangeMatch[2]);
  }

  // Parse single-bound changePct
  applyNumberRule(text, criteria, "minChangePct", [
    `今日(?:涨幅|上涨)(?:大于|高于|超过|不低于|>=|>)${numberPattern}%?`,
    `(?:涨幅|上涨)(?:大于|高于|超过|不低于|>=|>)${numberPattern}%?`
  ]);

  applyNumberRule(text, criteria, "maxChangePct", [
    `今日(?:涨幅|上涨)(?:小于|低于|少于|不高于|<=|<)${numberPattern}%?`,
    `(?:涨幅|上涨)(?:小于|低于|少于|不高于|<=|<)${numberPattern}%?`
  ]);

  // Boolean fallback: "涨幅为正/上涨" => today's change >= 0
  if (criteria.minChangePct === undefined) {
    if (/(今日|今天|当天|日内)/.test(text) && /(涨幅为正|上涨|涨幅大于0|涨幅>0|红盘)/.test(text)) {
      criteria.minChangePct = 0;
    } else if (!/(近?20日|20天|一个月|近?60日|60天|两个月)/.test(text) && /(涨幅为正|上涨|涨幅大于0|涨幅>0|红盘)/.test(text)) {
      criteria.minChangePct = 0;
    }
  }

  // Market keywords
  for (const word of Object.keys(marketKeywords)) {
    if (text.includes(word) && !criteria.markets.includes(word)) {
      criteria.markets.push(word);
    }
  }

  // ST exclusion: "非st", "不含st", "剔除st"
  if (/(?:非|不含|剔除|去掉|去除|排除|不要)\s*st/i.test(text) || /st\s*(?:除外|排除)/i.test(text)) {
    criteria.excludeST = true;
  }

  // Industry keywords
  for (const word of Object.keys(industryAliases)) {
    if (text.includes(word) && !criteria.industries.includes(word)) {
      criteria.industries.push(word);
    }
  }

  return criteria;
}

export function filterStocks(stockList, criteria, sortBy = "score") {
  const matched = stockList
    .filter((stock) => {
      return (
        matchesIndustry(stock, criteria.industries) &&
        matchesMarket(stock, criteria.markets) &&
        passPeMax(stock.pe, criteria.maxPe) &&
        passMin(stock.roe, criteria.minRoe) &&
        passMin(stock.turnover, criteria.minTurnover) &&
        passMin(stock.changePct, criteria.minChangePct) &&
        passMax(stock.changePct, criteria.maxChangePct) &&
        passMin(stock.change20d, criteria.minChange20d) &&
        (!criteria.excludeST || !isST(stock))
      );
    })
    .map((stock) => ({ ...stock, score: scoreStock(stock, criteria) }));

  return matched.sort((a, b) => {
    if (sortBy === "pe") return nullsLastAsc(a.pe, b.pe);
    return nullsLastDesc(a[sortBy], b[sortBy]);
  });
}

export function describeCriteria(criteria) {
  const chips = [];
  if (criteria.industries.length) chips.push(`行业：${criteria.industries.join(" / ")}`);
  if (criteria.markets.length) chips.push(`市场：${criteria.markets.join(" / ")}`);
  if (criteria.maxPe !== undefined) chips.push(`0 < 市盈率 ≤ ${criteria.maxPe}`);
  if (criteria.minRoe !== undefined) chips.push(`ROE ≥ ${criteria.minRoe}%`);
  if (criteria.minTurnover !== undefined) chips.push(`成交额 ≥ ${criteria.minTurnover}亿`);
  if (criteria.minChangePct !== undefined && criteria.maxChangePct !== undefined) {
    chips.push(`${criteria.minChangePct}% ≤ 今日涨幅 ≤ ${criteria.maxChangePct}%`);
  } else if (criteria.minChangePct !== undefined) {
    chips.push(`今日涨幅 ≥ ${criteria.minChangePct}%`);
  } else if (criteria.maxChangePct !== undefined) {
    chips.push(`今日涨幅 ≤ ${criteria.maxChangePct}%`);
  }
  if (criteria.minChange20d !== undefined) chips.push("60日涨幅为正");
  if (criteria.excludeST) chips.push("剔除ST");
  return chips;
}

export function removeUnsupportedCriteria(criteria, unsupportedFields) {
  const next = structuredClone(criteria);
  const warnings = [];

  if (unsupportedFields.includes("roe") && next.minRoe !== undefined) {
    delete next.minRoe;
    warnings.push("东方财富实时行情接口暂不提供 ROE，已忽略 ROE 条件。");
  }

  return { criteria: next, warnings };
}

function matchesIndustry(stock, industries) {
  if (!industries.length) return true;
  const stockIndustries = stock.industries || [];

  return industries.some((keyword) => {
    const aliases = industryAliases[keyword] || [keyword];
    return aliases.some((alias) => stockIndustries.some((item) => item === alias));
  });
}

function matchesMarket(stock, markets) {
  if (!markets.length) return true;
  return markets.some((keyword) => {
    const aliases = marketKeywords[keyword] || [keyword];
    return aliases.some((alias) => stock.market === alias);
  });
}

function isST(stock) {
  return /^\*?ST/i.test(stock.name);
}

function scoreStock(stock, criteria) {
  const roeScore = safeNumber(stock.roe) * 2;
  const growthScore = Math.min(safeNumber(stock.revenueGrowth), 40);
  const liquidityScore = Math.min(safeNumber(stock.turnover), 80) * 0.6;
  const todayScore = Math.max(Math.min(safeNumber(stock.changePct), 10), -10);
  const periodScore = Math.max(Math.min(safeNumber(stock.change20d), 20), -20);
  const valuationScore = criteria.maxPe === undefined ? 20 : Math.max(criteria.maxPe - safeNumber(stock.pe, criteria.maxPe), 0) * 1.2;
  return Math.round(roeScore + growthScore + liquidityScore + todayScore + periodScore + valuationScore);
}

function applyNumberRule(text, criteria, key, patterns) {
  if (criteria[key] !== undefined) return;
  for (const pattern of patterns) {
    const match = text.match(new RegExp(pattern, "i"));
    if (match) {
      criteria[key] = Number(match[1]);
      return;
    }
  }
}

function passMin(value, min) {
  return min === undefined || (value !== undefined && value !== null && value >= min);
}

function passPeMax(value, max) {
  return max === undefined || (value !== undefined && value !== null && value > 0 && value <= max);
}

function passMax(value, max) {
  return max === undefined || (value !== undefined && value !== null && value <= max);
}

function nullsLastAsc(a, b) {
  const aNull = a === undefined || a === null;
  const bNull = b === undefined || b === null;
  if (aNull && bNull) return 0;
  if (aNull) return 1;
  if (bNull) return -1;
  return a - b;
}

function nullsLastDesc(a, b) {
  const aNull = a === undefined || a === null;
  const bNull = b === undefined || b === null;
  if (aNull && bNull) return 0;
  if (aNull) return 1;
  if (bNull) return -1;
  return b - a;
}

function safeNumber(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function toNumber(value) {
  if (value === "" || value === undefined || value === null) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function splitKeywords(value) {
  if (!value) return [];
  return String(value)
    .split(/[、,，\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeText(value) {
  return String(value || "")
    .replace(/\s+/g, "")
    .toLowerCase();
}
