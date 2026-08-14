#!/usr/bin/env python3
"""
One-shot query + export CLI for automation / Agent workflows.

Examples:
  python scripts/query_and_export.py --db todo --sql "SELECT * FROM users LIMIT 10" --format csv
  python scripts/query_and_export.py --db todo --sql "SELECT id, name FROM users" --format json -o out.json

Environment:
  DB_QUERY_API_BASE  Base URL (default: http://localhost:8000)
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


DEFAULT_BASE = os.environ.get("DB_QUERY_API_BASE", "http://localhost:8000")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Execute a SQL query and export results as CSV or JSON",
    )
    parser.add_argument("--db", required=True, help="Database connection name")
    parser.add_argument("--sql", required=True, help="SELECT SQL to execute")
    parser.add_argument(
        "--format",
        choices=["csv", "json"],
        default="csv",
        help="Export format (default: csv)",
    )
    parser.add_argument(
        "-o",
        "--output",
        help="Output file path (default: exports/<db>_query_<timestamp>.<ext>)",
    )
    parser.add_argument(
        "--base-url",
        default=DEFAULT_BASE,
        help=f"API base URL (default: {DEFAULT_BASE})",
    )
    parser.add_argument(
        "--no-metadata",
        action="store_true",
        help="Omit metadata wrapper for JSON exports",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    url = f"{args.base_url.rstrip('/')}/api/v1/dbs/{args.db}/query/export"
    payload = {
        "sql": args.sql,
        "format": args.format,
        "includeMetadata": not args.no_metadata,
    }

    import json

    request = Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "*/*"},
        method="POST",
    )

    try:
        with urlopen(request, timeout=120) as response:
            content = response.read()
            filename_header = response.headers.get("X-Export-Filename")
            disposition = response.headers.get("Content-Disposition", "")
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        print(f"API error {exc.code}: {detail}", file=sys.stderr)
        return 1
    except URLError as exc:
        print(f"Failed to reach API at {url}: {exc.reason}", file=sys.stderr)
        print("Hint: start the backend with `make dev-backend`", file=sys.stderr)
        return 1

    if args.output:
        output_path = Path(args.output)
    else:
        export_dir = Path(__file__).resolve().parents[1] / "exports"
        export_dir.mkdir(parents=True, exist_ok=True)
        if filename_header:
            filename = filename_header
        elif "filename=" in disposition:
            filename = disposition.split("filename=")[-1].split(";")[0].strip().strip('"')
        else:
            filename = f"{args.db}_export.{args.format}"
        output_path = export_dir / filename

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(content)
    print(f"Exported {len(content)} bytes -> {output_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
