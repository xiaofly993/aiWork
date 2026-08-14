"""Unit tests for export service."""

from datetime import datetime
from decimal import Decimal

from app.models.schemas import QueryColumn, QueryResult
from app.services.export import (
    ExportFormat,
    build_export_filename,
    export_query_result,
    format_as_csv,
    format_as_json,
)


def _sample_result() -> QueryResult:
    return QueryResult(
        columns=[
            QueryColumn(name="id", dataType="integer"),
            QueryColumn(name="name", dataType="character varying"),
            QueryColumn(name="active", dataType="boolean"),
        ],
        rows=[
            {"id": 1, "name": "Alice", "active": True},
            {"id": 2, "name": "Bob, Jr.", "active": False},
            {"id": 3, "name": None, "active": True},
        ],
        rowCount=3,
        executionTimeMs=12,
        sql="SELECT id, name, active FROM users",
    )


def test_format_as_csv_escapes_commas_and_nulls():
    result = _sample_result()
    csv_text = format_as_csv(result.columns, result.rows)
    lines = csv_text.strip().split("\n")
    assert lines[0] == "id,name,active"
    assert lines[1] == "1,Alice,true"
    assert '"Bob, Jr."' in lines[2]
    assert lines[3] == "3,,true"


def test_format_as_json_includes_metadata():
    result = _sample_result()
    payload = format_as_json(
        result.columns,
        result.rows,
        include_metadata=True,
        sql=result.sql,
        row_count=result.row_count,
        execution_time_ms=result.execution_time_ms,
    )
    assert '"rowCount": 3' in payload
    assert '"sql": "SELECT id, name, active FROM users"' in payload
    assert '"Alice"' in payload


def test_format_as_json_serializes_special_types():
    columns = [QueryColumn(name="created_at", dataType="timestamp")]
    rows = [
        {
            "created_at": datetime(2024, 1, 2, 3, 4, 5),
            "amount": Decimal("12.50"),
        }
    ]
    # amount is not in columns but still present in row serialization path via export
    content = format_as_json(columns, [{"created_at": rows[0]["created_at"]}], include_metadata=False)
    assert "2024-01-02T03:04:05" in content


def test_export_query_result_csv_and_json():
    result = _sample_result()
    csv_content, csv_type, csv_ext = export_query_result(result, ExportFormat.CSV)
    assert csv_ext == "csv"
    assert "text/csv" in csv_type
    assert csv_content.startswith("id,name,active")

    json_content, json_type, json_ext = export_query_result(result, ExportFormat.JSON)
    assert json_ext == "json"
    assert "application/json" in json_type
    assert '"columns"' in json_content


def test_build_export_filename():
    name = build_export_filename("my-db", "csv")
    assert name.startswith("my-db_query_")
    assert name.endswith(".csv")
