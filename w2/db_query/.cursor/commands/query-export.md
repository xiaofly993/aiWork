---
description: 一键执行 SQL 查询并导出为 CSV/JSON
argument-hint: <db_name> <sql> [csv|json]
---

# 查询并导出（Query + Export）

将「执行查询」和「导出结果」拆解为可编排的子任务，一键完成。

## 参数

- `$1` 或第一个参数：数据库连接名（如 `todo`）
- `$2` 或第二个参数：SQL（SELECT）
- `$3` 可选：导出格式 `csv`（默认）或 `json`

若用户用自然语言描述（例如：「把 todo 库里所有用户导出成 CSV」），先：
1. 确认数据库连接名
2. 必要时调用 `/api/v1/dbs/{name}/query/natural` 生成 SQL
3. 再走下方自动化流程

## Agent 任务分解

按顺序执行，不要跳过失败步骤：

### 1. 获取查询结果（或一键导出）

优先使用一键接口（推荐）：

```bash
curl -sS -X POST "http://localhost:8000/api/v1/dbs/$1/query/export" \
  -H "Content-Type: application/json" \
  -d "{\"sql\": \"$2\", \"format\": \"${3:-csv}\"}" \
  -o "w2/db_query/exports/export.${3:-csv}"
```

或使用项目脚本：

```bash
cd w2/db_query/backend
uv run python scripts/query_and_export.py --db "$1" --sql "$2" --format "${3:-csv}"
```

等价 Makefile：

```bash
cd w2/db_query
make query-export DB="$1" SQL="$2" FORMAT="${3:-csv}"
```

### 2. 格式化数据

- `csv`：首行为列名，空值写为空字符串，布尔值为 `true`/`false`
- `json`：默认包含 `columns` / `rows` / `rowCount` / `sql` / `executionTimeMs`

### 3. 创建文件

- 默认输出目录：`w2/db_query/exports/`
- 文件名形如：`{db}_query_{timestamp}.{csv|json}`
- 向用户报告最终文件路径与行数摘要

## 交互话术

查询成功后，若用户未指定导出，主动询问：

> 需要将这次查询结果导出为 CSV 或 JSON 文件吗？

用户确认格式后立刻执行导出，并回复文件路径。

## 验收清单

- [ ] 后端 `/health` 可用
- [ ] 目标数据库连接已存在（`GET /api/v1/dbs`）
- [ ] 导出文件已生成且非空
- [ ] 格式与用户要求一致
