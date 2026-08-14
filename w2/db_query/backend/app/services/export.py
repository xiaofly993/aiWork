"""Query result export service (CSV / JSON)."""

from __future__ import annotations

import csv
import io
import json
from datetime import date, datetime
from decimal import Decimal
from enum import Enum
from typing import Any
from uuid import UUID

from app.models.schemas import QueryColumn, QueryResult


class ExportFormat(str, Enum):
    """Supported export formats."""

    CSV = "csv"
    JSON = "json"


def _serialize_cell(value: Any) -> Any:
    """Convert cell values into JSON/CSV-safe representations."""
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, (bytes, bytearray)):
        return value.decode("utf-8", errors="replace")
    if isinstance(value, (list, dict)):
        return value
    return value


def _csv_cell(value: Any) -> str:
    """Convert a cell value to a CSV string."""
    serialized = _serialize_cell(value)
    if serialized is None:
        return ""
    if isinstance(serialized, bool):
        return "true" if serialized else "false"
    if isinstance(serialized, (list, dict)):
        return json.dumps(serialized, ensure_ascii=False)
    return str(serialized)


def format_as_csv(columns: list[QueryColumn], rows: list[dict[str, Any]]) -> str:
    """Format query result rows as CSV text."""
    buffer = io.StringIO()
    fieldnames = [col.name for col in columns]
    writer = csv.DictWriter(
        buffer,
        fieldnames=fieldnames,
        extrasaction="ignore",
        lineterminator="\n",
    )
    writer.writeheader()
    for row in rows:
        writer.writerow({name: _csv_cell(row.get(name)) for name in fieldnames})
    return buffer.getvalue()


def format_as_json(
    columns: list[QueryColumn],
    rows: list[dict[str, Any]],
    *,
    include_metadata: bool = True,
    sql: str | None = None,
    row_count: int | None = None,
    execution_time_ms: int | None = None,
) -> str:
    """Format query result rows as pretty-printed JSON text."""
    serialized_rows = [
        {key: _serialize_cell(value) for key, value in row.items()} for row in rows
    ]

    if include_metadata:
        payload: dict[str, Any] = {
            "columns": [
                {"name": col.name, "dataType": col.data_type} for col in columns
            ],
            "rows": serialized_rows,
            "rowCount": row_count if row_count is not None else len(serialized_rows),
        }
        if sql is not None:
            payload["sql"] = sql
        if execution_time_ms is not None:
            payload["executionTimeMs"] = execution_time_ms
    else:
        payload = serialized_rows  # type: ignore[assignment]

    return json.dumps(payload, ensure_ascii=False, indent=2)


def export_query_result(
    result: QueryResult,
    export_format: ExportFormat,
    *,
    include_metadata: bool = True,
) -> tuple[str, str, str]:
    """
    Export a QueryResult to the requested format.

    Returns:
        Tuple of (content, media_type, file_extension)
    """
    if export_format == ExportFormat.CSV:
        content = format_as_csv(result.columns, result.rows)
        return content, "text/csv; charset=utf-8", "csv"

    if export_format == ExportFormat.JSON:
        content = format_as_json(
            result.columns,
            result.rows,
            include_metadata=include_metadata,
            sql=result.sql,
            row_count=result.row_count,
            execution_time_ms=result.execution_time_ms,
        )
        return content, "application/json; charset=utf-8", "json"

    raise ValueError(f"Unsupported export format: {export_format}")


def build_export_filename(database_name: str, extension: str) -> str:
    """Build a timestamped export filename."""
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    safe_name = "".join(ch if ch.isalnum() or ch in "-_" else "_" for ch in database_name)
    return f"{safe_name}_query_{stamp}.{extension}"
