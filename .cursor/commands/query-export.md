---
description: 一键执行 SQL 查询并导出为 CSV/JSON（db_query）
argument-hint: <db_name> "<sql>" [csv|json]
---

# /query-export — 查询并导出

将「获取查询结果 → 格式化数据 → 创建文件」一键完成。面向 `w2/db_query` 智能数据库查询工具。

## 用法

```
/query-export demo_shop "SELECT * FROM orders LIMIT 20" csv
/query-export demo_shop "SELECT name, city FROM customers" json
```

自然语言也可：

> 把 demo_shop 里已完成订单导出成 JSON

先解析 db / SQL / format，再执行下方步骤。

## 执行步骤（按序）

1. **健康检查**

```bash
curl -s http://localhost:8000/health
```

若失败，提示启动后端：

```bash
cd geektime-bootcamp-ai-master/w2/db_query/backend
# Windows:
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

2. **确认连接**

```bash
curl -s http://localhost:8000/api/v1/dbs
```

默认演示库名：`demo_shop`

3. **一键查询 + 导出**

```bash
cd geektime-bootcamp-ai-master/w2/db_query/backend
uv run python scripts/query_and_export.py --db demo_shop --sql "SELECT * FROM products LIMIT 10" --format csv
```

或：

```bash
cd geektime-bootcamp-ai-master/w2/db_query
make query-export DB=demo_shop SQL="SELECT * FROM orders LIMIT 10" FORMAT=json
```

4. **汇报**：文件路径、字节数；必要时预览前几行。

## 子任务分解

| 子任务 | 实现 |
|--------|------|
| 获取查询结果 | `POST /api/v1/dbs/{name}/query/export` |
| 格式化数据 | `app/services/export.py` |
| 创建文件 | CLI → `w2/db_query/exports/` |

## 交互话术

若用户只说「查一下」未提导出，查询成功后主动问：

> 需要将这次查询结果导出为 CSV 或 JSON 文件吗？
