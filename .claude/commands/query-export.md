---
description: 一键执行 SQL 查询并导出为 CSV/JSON（db_query）
argument-hint: <db_name> "<sql>" [csv|json]
allowed-tools: Bash(*)
---

# /query-export — 查询并导出

把「获取查询结果 → 格式化数据 → 创建文件」串成自动化流水线。项目路径：`geektime-bootcamp-ai-master/w2/db_query`。

## 用法

```
/query-export demo_shop "SELECT * FROM orders LIMIT 20" csv
/query-export demo_shop "SELECT * FROM customers" json
```

自然语言：

> 把 demo_shop 未完成订单导出成 CSV

## 执行步骤（必须按序）

1. `curl -s http://localhost:8000/health`
2. `curl -s http://localhost:8000/api/v1/dbs`
3. 一键导出：

```bash
cd geektime-bootcamp-ai-master/w2/db_query/backend && uv run python scripts/query_and_export.py \
  --db demo_shop \
  --sql "SELECT * FROM products LIMIT 10" \
  --format csv
```

4. 汇报输出路径与摘要。

## 子任务

| 子任务 | 实现 |
|--------|------|
| 获取查询结果 | `POST /api/v1/dbs/{name}/query/export` |
| 格式化数据 | `app/services/export.py` |
| 创建文件 | `exports/` |

查询成功但用户未指定导出时，主动询问：

> 需要将这次查询结果导出为 CSV 或 JSON 文件吗？
