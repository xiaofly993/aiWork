/** Client-side helpers for exporting query results. */

import { QueryResult } from "../types/query";

export type ExportFormat = "csv" | "json";

function serializeCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function formatResultAsCsv(result: QueryResult): string {
  const headers = result.columns.map((col) => col.name);
  const lines = [headers.join(",")];

  for (const row of result.rows) {
    const cells = headers.map((name) => escapeCsvCell(serializeCell(row[name])));
    lines.push(cells.join(","));
  }

  return lines.join("\n");
}

export function formatResultAsJson(result: QueryResult): string {
  return JSON.stringify(
    {
      columns: result.columns,
      rows: result.rows,
      rowCount: result.rowCount,
      executionTimeMs: result.executionTimeMs,
      sql: result.sql,
    },
    null,
    2
  );
}

export function buildExportFilename(
  databaseName: string,
  format: ExportFormat
): string {
  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .replace("T", "_")
    .slice(0, 19);
  const safeName = databaseName.replace(/[^a-zA-Z0-9-_]/g, "_");
  return `${safeName}_query_${stamp}.${format}`;
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function exportQueryResult(
  result: QueryResult,
  format: ExportFormat,
  databaseName: string
): void {
  if (format === "csv") {
    downloadTextFile(
      formatResultAsCsv(result),
      buildExportFilename(databaseName, "csv"),
      "text/csv;charset=utf-8"
    );
    return;
  }

  downloadTextFile(
    formatResultAsJson(result),
    buildExportFilename(databaseName, "json"),
    "application/json;charset=utf-8"
  );
}
