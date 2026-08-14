---
description: 一键执行 SQL 查询并导出为 CSV/JSON
argument-hint: <db_name> <sql> [csv|json]
allowed-tools: Bash(*)
---

# /query-export — 查询并导出

把「获取查询结果 → 格式化数据 → 创建文件」串成一条自动化流水线。

## 用法

```
/query-export todo "SELECT * FROM users LIMIT 20" csv
/query-export interview_db "SELECT * FROM candidates" json
```

自然语言也可以，例如：

> 把 todo 里未完成的任务导出成 JSON

此时先解析出 db / SQL / format，再执行下方步骤。

## 执行步骤（必须按序）

1. **健康检查**：`curl -s http://localhost:8000/health`
   - 若失败，提示用户先 `make -C w2/db_query dev-backend`
2. **确认连接**：`curl -s http://localhost:8000/api/v1/dbs | python -m json.tool`
3. **一键查询+导出**：

```bash
cd w2/db_query/backend && uv run python scripts/query_and_export.py \
  --db "$ARGUMENTS" 
```

更明确的参数形式：

```bash
cd w2/db_query && make query-export DB=<name> SQL="<select...>" FORMAT=csv|json
```

4. **汇报**：输出文件路径、字节数；必要时读取前几行预览。

## 子任务对照

| 子任务 | 实现 |
|--------|------|
| 获取查询结果 | `POST /api/v1/dbs/{name}/query/export` 内部执行 SQL |
| 格式化数据 | `app/services/export.py`（CSV / JSON） |
| 创建文件 | CLI 写入 `w2/db_query/exports/` |

## 导出后交互

若用户只说了「查一下」而没说导出，查询成功后询问：

> 需要将这次查询结果导出为 CSV 或 JSON 文件吗？
