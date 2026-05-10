# A股真实行情选股原型

一个零依赖的本地 Web 应用，用自然语言和结构化条件筛选真实 A 股行情候选股票。

## 运行

```bash
npm.cmd run dev
```

打开 `http://localhost:5173`。

刷新真实行情快照：

```bash
npm.cmd run refresh:data
```

## 当前能力

- 前端通过 `POST /api/stocks/filter` 调用后端筛选接口。
- 后端默认从东方财富公开行情接口拉取沪深 A 股实时行情，并缓存 60 秒。
- 如果运行环境临时不能联网，会读取 `data/eastmoney-cache.json` 中最近一次真实行情快照。
- 支持自然语言解析：行业、市盈率、ROE、成交额、阶段涨幅为正。
- 支持手动条件覆盖：行业关键词、最高市盈率、最低 ROE、最低成交额。
- 支持按综合评分、成交额、今日涨幅、60 日涨幅、市盈率、总市值排序。
- 东方财富实时行情源暂不提供 ROE，输入 ROE 条件时接口会提示并忽略该条件。
- `src/data.js` 仅作为测试样例数据，真实数据适配在 `src/providers/eastmoney.js`。

## 接口

`POST /api/stocks/filter`

请求：

```json
{
  "prompt": "找市盈率低于25，近60日涨幅为正，成交额大于20亿的半导体股票",
  "formValues": {
    "industry": "半导体",
    "maxPe": "25",
    "minRoe": "",
    "minTurnover": "20"
  },
  "sortBy": "score"
}
```

响应：

```json
{
  "criteria": {},
  "chips": ["市盈率 ≤ 25"],
  "warnings": [],
  "source": "eastmoney",
  "fetchedAt": "2026-05-10T00:00:00.000Z",
  "total": 5529,
  "results": []
}
```

选股结果只适合作为研究候选，不构成投资建议。
