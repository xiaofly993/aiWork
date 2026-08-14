"""Unit tests for query export API endpoints."""

from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, SQLModel, create_engine

from app.database import get_session
from app.main import app
from app.models.database import ConnectionStatus, DatabaseConnection
from app.models.schemas import QueryColumn, QueryResult
from app.services.sql_validator import SqlValidationError


@pytest.fixture
def test_session():
    """Create an in-memory SQLite session for testing."""
    from app.models.database import DatabaseConnection  # noqa: F401
    from app.models.metadata import DatabaseMetadata  # noqa: F401
    from app.models.query import QueryHistory  # noqa: F401

    engine = create_engine(
        "sqlite:///file:test_export_api?mode=memory&cache=shared&uri=true",
        connect_args={"check_same_thread": False, "uri": True},
    )
    SQLModel.metadata.create_all(engine)
    session = Session(engine, expire_on_commit=False)
    yield session
    session.close()
    engine.dispose()


@pytest.fixture
def client(test_session):
    """Create TestClient with test database session."""

    def get_test_session():
        return test_session

    app.dependency_overrides[get_session] = get_test_session
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def sample_connection(test_session):
    """Create a sample database connection."""
    conn = DatabaseConnection(
        name="test_db",
        url="postgresql://user:pass@localhost/testdb",
        description="Test database",
        status=ConnectionStatus.ACTIVE,
        last_connected_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    test_session.add(conn)
    test_session.commit()
    test_session.refresh(conn)
    return conn


def _mock_result() -> QueryResult:
    return QueryResult(
        columns=[
            QueryColumn(name="id", dataType="integer"),
            QueryColumn(name="name", dataType="character varying"),
        ],
        rows=[{"id": 1, "name": "Alice"}, {"id": 2, "name": "Bob"}],
        rowCount=2,
        executionTimeMs=15,
        sql="SELECT id, name FROM users",
    )


class TestQueryExportApi:
    """Tests for one-shot query + export endpoint."""

    @patch(
        "app.api.v1.queries.execute_query_with_service",
        new_callable=AsyncMock,
    )
    def test_export_csv_success(self, mock_execute, client, sample_connection):
        mock_execute.return_value = _mock_result()

        response = client.post(
            "/api/v1/dbs/test_db/query/export",
            json={"sql": "SELECT id, name FROM users", "format": "csv"},
        )

        assert response.status_code == 200
        assert "text/csv" in response.headers["content-type"]
        assert "attachment" in response.headers["content-disposition"]
        assert response.text.startswith("id,name")
        assert "Alice" in response.text
        mock_execute.assert_awaited_once()

    @patch(
        "app.api.v1.queries.execute_query_with_service",
        new_callable=AsyncMock,
    )
    def test_export_json_success(self, mock_execute, client, sample_connection):
        mock_execute.return_value = _mock_result()

        response = client.post(
            "/api/v1/dbs/test_db/query/export",
            json={"sql": "SELECT id, name FROM users", "format": "json"},
        )

        assert response.status_code == 200
        assert "application/json" in response.headers["content-type"]
        body = response.json()
        assert body["rowCount"] == 2
        assert body["rows"][0]["name"] == "Alice"

    @patch(
        "app.api.v1.queries.execute_query_with_service",
        new_callable=AsyncMock,
    )
    def test_export_validation_error(self, mock_execute, client, sample_connection):
        mock_execute.side_effect = SqlValidationError("Only SELECT queries are allowed")

        response = client.post(
            "/api/v1/dbs/test_db/query/export",
            json={"sql": "DELETE FROM users", "format": "csv"},
        )

        assert response.status_code == 400
        assert "Only SELECT" in response.json()["detail"]

    def test_export_database_not_found(self, client):
        response = client.post(
            "/api/v1/dbs/missing/query/export",
            json={"sql": "SELECT 1", "format": "csv"},
        )
        assert response.status_code == 404


class TestResultExportApi:
    """Tests for exporting already-fetched results."""

    def test_export_existing_result_csv(self, client, sample_connection):
        response = client.post(
            "/api/v1/dbs/test_db/export",
            json={
                "columns": [
                    {"name": "id", "dataType": "integer"},
                    {"name": "name", "dataType": "character varying"},
                ],
                "rows": [{"id": 1, "name": "Alice"}],
                "format": "csv",
                "sql": "SELECT 1",
                "rowCount": 1,
                "executionTimeMs": 5,
            },
        )

        assert response.status_code == 200
        assert response.text.startswith("id,name")
        assert "Alice" in response.text

    def test_export_existing_result_requires_columns(self, client, sample_connection):
        response = client.post(
            "/api/v1/dbs/test_db/export",
            json={"columns": [], "rows": [], "format": "json"},
        )
        assert response.status_code == 400
