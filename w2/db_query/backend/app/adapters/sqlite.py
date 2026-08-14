"""SQLite database adapter (stdlib sqlite3, async via thread pool)."""

from __future__ import annotations

import asyncio
import sqlite3
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import unquote, urlparse

from app.adapters.base import (
    ConnectionConfig,
    DatabaseAdapter,
    MetadataResult,
    QueryResult,
)


def resolve_sqlite_path(url: str) -> str:
    """Convert sqlite:// URL to a filesystem path or :memory:."""
    raw = url.strip()
    if raw in {"sqlite:///:memory:", "sqlite://memory", "sqlite::memory:"}:
        return ":memory:"

    parsed = urlparse(raw)
    if parsed.scheme not in {"sqlite", "sqlite3"}:
        raise ValueError(f"Invalid SQLite URL: {url}")

    # sqlite:///relative.db  -> /relative.db in urlparse.path on Unix-style
    # sqlite:///C:/data.db   -> /C:/data.db
    path = unquote(parsed.path or "")
    if path.startswith("/") and len(path) > 2 and path[2] == ":":
        # Windows drive path: /C:/foo -> C:/foo
        path = path[1:]
    if not path:
        raise ValueError(f"SQLite URL missing path: {url}")
    return path


class SQLiteAdapter(DatabaseAdapter):
    """SQLite adapter using the standard library."""

    def __init__(self, config: ConnectionConfig):
        super().__init__(config)
        self._db_path = resolve_sqlite_path(config.url)

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self._db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    async def test_connection(self) -> Tuple[bool, Optional[str]]:
        try:
            def _test() -> None:
                conn = self._connect()
                try:
                    conn.execute("SELECT 1")
                finally:
                    conn.close()

            await asyncio.to_thread(_test)
            return True, None
        except Exception as e:
            return False, str(e)

    async def get_connection_pool(self) -> str:
        """SQLite has no pool; return the resolved path as a handle."""
        if self._pool is None:
            if self._db_path != ":memory:":
                Path(self._db_path).parent.mkdir(parents=True, exist_ok=True)
            self._pool = self._db_path
        return self._pool

    async def close_connection_pool(self) -> None:
        self._pool = None

    async def extract_metadata(self) -> MetadataResult:
        await self.get_connection_pool()

        def _extract() -> MetadataResult:
            conn = self._connect()
            try:
                table_rows = conn.execute(
                    """
                    SELECT name, type
                    FROM sqlite_master
                    WHERE type IN ('table', 'view')
                      AND name NOT LIKE 'sqlite_%'
                    ORDER BY type, name
                    """
                ).fetchall()

                tables: List[Dict[str, Any]] = []
                views: List[Dict[str, Any]] = []

                for row in table_rows:
                    name = row["name"]
                    obj_type = row["type"]
                    columns = self._get_columns(conn, name)
                    meta: Dict[str, Any] = {
                        "name": name,
                        "type": "view" if obj_type == "view" else "table",
                        "schemaName": "main",
                        "columns": columns,
                    }
                    if obj_type == "table":
                        count = conn.execute(
                            f'SELECT COUNT(*) AS c FROM "{name}"'
                        ).fetchone()["c"]
                        meta["rowCount"] = count
                        tables.append(meta)
                    else:
                        views.append(meta)

                return MetadataResult(tables=tables, views=views)
            finally:
                conn.close()

        return await asyncio.to_thread(_extract)

    def _get_columns(
        self, conn: sqlite3.Connection, table_name: str
    ) -> List[Dict[str, Any]]:
        info = conn.execute(f'PRAGMA table_info("{table_name}")').fetchall()
        columns: List[Dict[str, Any]] = []
        for col in info:
            columns.append(
                {
                    "name": col["name"],
                    "dataType": (col["type"] or "TEXT").lower() or "text",
                    "nullable": col["notnull"] == 0,
                    "primaryKey": col["pk"] == 1,
                    "unique": False,
                    "defaultValue": col["dflt_value"],
                }
            )
        return columns

    async def execute_query(self, sql: str) -> QueryResult:
        await self.get_connection_pool()

        def _run() -> QueryResult:
            conn = self._connect()
            try:
                cursor = conn.execute(sql)
                raw_rows = cursor.fetchall()
                description = cursor.description or []
                col_names = [item[0] for item in description]

                columns = [
                    {"name": name, "dataType": self._infer_type(raw_rows, idx)}
                    for idx, name in enumerate(col_names)
                ]
                rows: List[Dict[str, Any]] = []
                for row in raw_rows:
                    item: Dict[str, Any] = {}
                    for name in col_names:
                        item[name] = self._serialize(row[name])
                    rows.append(item)

                return QueryResult(columns=columns, rows=rows, row_count=len(rows))
            finally:
                conn.close()

        return await asyncio.to_thread(_run)

    def _infer_type(self, rows: List[sqlite3.Row], index: int) -> str:
        for row in rows[:20]:
            value = row[index]
            if value is None:
                continue
            if isinstance(value, bool):
                return "boolean"
            if isinstance(value, int):
                return "integer"
            if isinstance(value, float):
                return "real"
            if isinstance(value, (datetime, date)):
                return "datetime"
            return "text"
        return "text"

    def _serialize(self, value: Any) -> Any:
        if isinstance(value, (datetime, date)):
            return value.isoformat()
        if isinstance(value, Decimal):
            return float(value)
        if isinstance(value, bytes):
            return value.decode("utf-8", errors="replace")
        return value

    def get_dialect_name(self) -> str:
        return "sqlite"

    def get_identifier_quote_char(self) -> str:
        return '"'
