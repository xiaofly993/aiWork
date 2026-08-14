# 查询结果导出功能设计文档（FEATURE_EXPORT）

## 1. 背景与目标

在第二周「智能数据库查询工具」基础上，新增**数据导出模块**，满足：

1. 至少支持 **CSV**、**JSON** 两种导出格式
2. 「执行查询 + 导出结果」可一键完成（API / CLI / Agent Command）
3. 查询成功后，通过界面或自然语言主动提示用户是否导出

## 2. 设计思路

### 2.1 任务分解（Agent 友好）

将「导出数据」拆成三个可独立验证的子任务：

| 子任务 | 职责 | 实现位置 |
|--------|------|----------|
| 获取查询结果 | 校验连接、校验 SELECT、执行 SQL、写入 history | 既有 `query_wrapper` / `database_service` |
| 格式化数据 | 列序对齐、空值/布尔/时间/Decimal 序列化 | 新增 `app/services/export.py` |
| 创建文件 | 生成带时间戳文件名、返回 attachment / 落盘 | API `Response` + CLI `query_and_export.py` |

Agent / Command 只需编排这三步；一键接口把前两步合并，第三步由客户端落盘。

### 2.2 双路径导出

```
┌─────────────────┐     查询成功      ┌──────────────────┐
│  UI 执行查询     │ ───────────────► │ 内存中的 QueryResult │
└─────────────────┘                   └────────┬─────────┘
                                               │
                     ┌─────────────────────────┼─────────────────────────┐
                     ▼                         ▼                         ▼
            前端本地导出                POST /{db}/export          用户点「暂不导出」
         (utils/export.ts)           （服务端再格式化）              （仅保留表格）
                     │
                     └─► 浏览器下载 CSV / JSON

┌─────────────────┐
│ Agent / Makefile │ ──► POST /{db}/query/export ──► 一次请求完成查询+格式化+下载
└─────────────────┘
```

- **交互路径（UI）**：先查后问，避免误导出；默认用前端本地格式化，零额外往返。
- **自动化路径（Agent/CLI）**：`/query/export` 一键完成，适合脚本与 Command。

### 2.3 格式约定

**CSV**

- 首行为列名（与 `QueryResult.columns` 顺序一致）
- `NULL` → 空字符串
- 布尔 → `true` / `false`
- 含逗号/引号的字段按 RFC4180 转义

**JSON**

- 默认带元数据：

```json
{
  "columns": [{"name": "id", "dataType": "integer"}],
  "rows": [{"id": 1}],
  "rowCount": 1,
  "executionTimeMs": 12,
  "sql": "SELECT ..."
}
```

- `includeMetadata=false` 时可只输出行数组，便于管道处理

## 3. API 设计

### 3.1 一键查询并导出

`POST /api/v1/dbs/{name}/query/export`

```json
{
  "sql": "SELECT * FROM users LIMIT 10",
  "format": "csv",
  "includeMetadata": true
}
```

响应：文件流（`Content-Disposition: attachment`），并带 `X-Export-Filename`。

### 3.2 导出已有结果

`POST /api/v1/dbs/{name}/export`

请求体携带 `columns` + `rows` + `format`，不重新执行 SQL。适合 UI 或缓存结果复用。

## 4. 用户交互

### 4.1 界面

1. 点击 **Execute** 查询成功且 `rowCount > 0` 时，弹出 Modal：
   > 需要将这次查询结果导出为 CSV 或 JSON 文件吗？
2. 结果表工具栏提供「导出结果」下拉（CSV / JSON），随时可再次导出。

### 4.2 自然语言 / Agent

- Cursor Command：`.cursor/commands/query-export.md`
- Claude Code Command：`.claude/commands/query-export.md`
- 话术：用户未指定格式时主动询问 CSV 或 JSON，确认后调用一键接口或 `make query-export`

## 5. 自动化入口

```bash
# Makefile
make query-export DB=todo SQL="SELECT * FROM users LIMIT 10" FORMAT=csv

# CLI
cd backend && uv run python scripts/query_and_export.py \
  --db todo --sql "SELECT * FROM users LIMIT 10" --format json

# curl
curl -X POST http://localhost:8000/api/v1/dbs/todo/query/export \
  -H "Content-Type: application/json" \
  -d '{"sql":"SELECT 1 AS n","format":"csv"}' -o out.csv
```

默认落盘目录：`w2/db_query/exports/`（已加入 `.gitignore`）。

## 6. 工具链整合（Cursor × Claude Code）

| 能力 | Cursor | Claude Code |
|------|--------|-------------|
| 快速理解/扩展代码库、补齐前端组件 | 擅长（本功能的服务层、UI、测试主要由 Cursor 迭代） | 可复核 |
| 多步骤流水线（查库 → 格式化 → 写文件 → 汇报） | 可用自定义 Command | Agent + `/query-export` 更适合长链路编排 |
| 建议用法 | 用 Cursor 改代码、跑单测；用 Command/Makefile 触发导出 | 用 Agent 把自然语言拆成子任务并调用同一套 API |

同一套后端导出服务被 UI、CLI、两种 Agent Command 复用，避免多套格式化逻辑。

## 7. 代码变更清单

**后端**

- `app/services/export.py` — 格式化核心
- `app/models/schemas.py` — `QueryExportInput` / `ResultExportInput`
- `app/api/v1/queries.py` — `/query/export`、`/export`
- `backend/scripts/query_and_export.py` — CLI
- `tests/unit/test_export.py`、`tests/unit/test_api_export.py`

**前端**

- `src/utils/export.ts` — 浏览器端 CSV/JSON 下载
- `src/components/ResultTable.tsx` — 导出菜单
- `src/pages/queries/execute.tsx` — 查询后导出询问 Modal

**自动化与文档**

- `Makefile` → `query-export` target
- `.cursor/commands/query-export.md`
- `.claude/commands/query-export.md`
- `fixtures/test.rest` — 导出用例
- 本文档 `FEATURE_EXPORT.md`

## 8. 测试建议

```bash
cd w2/db_query/backend && uv run pytest tests/unit/test_export.py tests/unit/test_api_export.py -v
```

手动：启动前后端 → 执行查询 → 确认 AI 助手询问 / Modal → 导出 CSV/JSON → 试用自然语言「导出为 JSON」→ 再用 `/query-export` 或 `make query-export` 验证一键路径。

## 9. 需求对照清单

| 功能要求 | 状态 | 实现 |
|----------|------|------|
| 至少 CSV / JSON 两种导出 | ✅ | 前端下载 + 后端 `/query/export`、`/export` |
| 一键/命令完成「查询+导出」 | ✅ | UI「执行并导出」下拉；`make query-export`；CLI；Cursor/Claude `/query-export`；Claude Agent `query-export-agent` |
| 自然语言或界面触发导出 | ✅ | 查询后 AI 助手询问；弹窗；结果区按钮；自然语言「导出为 CSV/JSON」「…并导出为 json」 |
| FEATURE_EXPORT.md 设计文档 | ✅ | 本文档 |

### 自然语言示例

- `导出为 CSV` / `导出为 JSON`（对当前结果）
- `查询已完成订单并导出为 CSV`（生成 SQL → 执行 → 导出）
- Agent：`/query-export demo_shop "SELECT * FROM orders LIMIT 20" csv`
