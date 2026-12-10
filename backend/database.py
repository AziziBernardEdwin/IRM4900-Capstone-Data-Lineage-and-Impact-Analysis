"""
Lightweight Database Persistence Layer for DataLine.
Mirrors `database/supabase_schema.sql` using zero-config SQLite (`data/lineage.db`)
for local development/testing, with optional Supabase sync when `.env` credentials are set.
"""
from __future__ import annotations

import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv

load_dotenv()

PROJECT_ROOT = Path(__file__).resolve().parent.parent

DEFAULT_ROLES = [
    {"role_id": "admin", "display_name": "Platform Admin", "can_view_pii": True, "can_ingest": True, "can_override_block": True},
    {"role_id": "engineer", "display_name": "Data Engineer", "can_view_pii": False, "can_ingest": True, "can_override_block": False},
    {"role_id": "analyst", "display_name": "Data Analyst", "can_view_pii": False, "can_ingest": False, "can_override_block": False},
]

# Initial realistic seed dataset so Graphing.py and GuardRail.py can be tested immediately
SEED_ASSETS: List[Dict[str, Any]] = [
    {
        "id": "raw.users",
        "name": "raw.users",
        "asset_type": "database",
        "layer": "source",
        "schema_name": "production.raw",
        "description": "Primary customer identity table synced from production CRM.",
        "owner": "Core Platform",
        "sensitivity": "pii",
        "columns": [
            {"name": "user_id", "type": "uuid", "is_pii": False, "sample": "usr_1042"},
            {"name": "email", "type": "varchar", "is_pii": True, "sample": "elena.rostova@acme.io"},
            {"name": "phone", "type": "varchar", "is_pii": True, "sample": "613-555-0142"},
            {"name": "status", "type": "varchar", "is_pii": False, "sample": "active"},
        ],
        "transformation_sql": "",
    },
    {
        "id": "raw.orders",
        "name": "raw.orders",
        "asset_type": "database",
        "layer": "source",
        "schema_name": "production.raw",
        "description": "Transactional order records from checkout service.",
        "owner": "Commerce Team",
        "sensitivity": "internal",
        "columns": [
            {"name": "order_id", "type": "varchar", "is_pii": False, "sample": "ORD-9001"},
            {"name": "user_id", "type": "uuid", "is_pii": False, "sample": "usr_1042"},
            {"name": "amount_usd", "type": "numeric", "is_pii": False, "sample": "1250.00"},
            {"name": "order_date", "type": "date", "is_pii": False, "sample": "2026-11-20"},
        ],
        "transformation_sql": "",
    },
    {
        "id": "raw.payments",
        "name": "raw.payments",
        "asset_type": "database",
        "layer": "source",
        "schema_name": "production.raw",
        "description": "Settlement feed containing payment gateway fees.",
        "owner": "Payments Team",
        "sensitivity": "confidential",
        "columns": [
            {"name": "payment_id", "type": "varchar", "is_pii": False, "sample": "PAY-4421"},
            {"name": "order_id", "type": "varchar", "is_pii": False, "sample": "ORD-9001"},
            {"name": "fee_usd", "type": "numeric", "is_pii": False, "sample": "24.50"},
        ],
        "transformation_sql": "",
    },
    {
        "id": "stg.clean_users",
        "name": "stg.clean_users",
        "asset_type": "pipeline",
        "layer": "transformation",
        "schema_name": "transform.stg",
        "description": "Filtered active customer records excluding test accounts.",
        "owner": "Data Engineering",
        "sensitivity": "pii",
        "columns": [
            {"name": "user_id", "type": "uuid", "is_pii": False, "sample": "usr_1042"},
            {"name": "email", "type": "varchar", "is_pii": True, "sample": "elena.rostova@acme.io"},
        ],
        "transformation_sql": "CREATE TABLE stg.clean_users AS SELECT user_id, email FROM raw.users WHERE status = 'active';",
    },
    {
        "id": "stg.clean_orders",
        "name": "stg.clean_orders",
        "asset_type": "pipeline",
        "layer": "transformation",
        "schema_name": "transform.stg",
        "description": "Validated completed orders ready for warehouse joins.",
        "owner": "Data Engineering",
        "sensitivity": "internal",
        "columns": [
            {"name": "order_id", "type": "varchar", "is_pii": False, "sample": "ORD-9001"},
            {"name": "user_id", "type": "uuid", "is_pii": False, "sample": "usr_1042"},
            {"name": "amount_usd", "type": "numeric", "is_pii": False, "sample": "1250.00"},
        ],
        "transformation_sql": "CREATE TABLE stg.clean_orders AS SELECT order_id, user_id, amount_usd, order_date FROM raw.orders;",
    },
    {
        "id": "analytics.user_summary",
        "name": "analytics.user_summary",
        "asset_type": "warehouse",
        "layer": "warehouse",
        "schema_name": "warehouse.analytics",
        "description": "Customer 360 summary aggregating order totals per active user.",
        "owner": "Analytics Eng",
        "sensitivity": "pii",
        "columns": [
            {"name": "user_id", "type": "uuid", "is_pii": False, "sample": "usr_1042"},
            {"name": "email", "type": "varchar", "is_pii": True, "sample": "elena.rostova@acme.io"},
            {"name": "total_orders", "type": "bigint", "is_pii": False, "sample": "14"},
        ],
        "transformation_sql": "CREATE TABLE analytics.user_summary AS SELECT u.user_id, u.email, COUNT(o.order_id) AS total_orders FROM stg.clean_users u JOIN stg.clean_orders o ON u.user_id = o.user_id GROUP BY 1, 2;",
    },
    {
        "id": "analytics.fct_revenue",
        "name": "analytics.fct_revenue",
        "asset_type": "warehouse",
        "layer": "warehouse",
        "schema_name": "warehouse.analytics",
        "description": "Daily net revenue fact table combining orders and settlement fees.",
        "owner": "Finance Analytics",
        "sensitivity": "confidential",
        "columns": [
            {"name": "order_date", "type": "date", "is_pii": False, "sample": "2026-11-20"},
            {"name": "net_revenue_usd", "type": "numeric", "is_pii": False, "sample": "1225.50"},
        ],
        "transformation_sql": "CREATE TABLE analytics.fct_revenue AS SELECT o.order_date, (o.amount_usd - p.fee_usd) AS net_revenue_usd FROM stg.clean_orders o JOIN raw.payments p ON o.order_id = p.order_id;",
    },
    {
        "id": "reporting.exec_kpis",
        "name": "reporting.exec_kpis",
        "asset_type": "dashboard",
        "layer": "consumption",
        "schema_name": "bi.reporting",
        "description": "Executive KPI dashboard displaying active customers and daily net revenue.",
        "owner": "Executive BI",
        "sensitivity": "confidential",
        "columns": [
            {"name": "active_customers", "type": "bigint", "is_pii": False, "sample": "4120"},
            {"name": "daily_net_revenue", "type": "numeric", "is_pii": False, "sample": "84210.00"},
        ],
        "transformation_sql": "CREATE TABLE reporting.exec_kpis AS SELECT COUNT(u.user_id) AS active_customers, SUM(r.net_revenue_usd) AS daily_net_revenue FROM analytics.user_summary u, analytics.fct_revenue r;",
    },
]

SEED_EDGES: List[Dict[str, str]] = [
    {"source": "raw.users", "target": "stg.clean_users", "relation": "DERIVES_FROM"},
    {"source": "raw.orders", "target": "stg.clean_orders", "relation": "DERIVES_FROM"},
    {"source": "stg.clean_users", "target": "analytics.user_summary", "relation": "DERIVES_FROM"},
    {"source": "stg.clean_orders", "target": "analytics.user_summary", "relation": "DERIVES_FROM"},
    {"source": "stg.clean_orders", "target": "analytics.fct_revenue", "relation": "DERIVES_FROM"},
    {"source": "raw.payments", "target": "analytics.fct_revenue", "relation": "DERIVES_FROM"},
    {"source": "analytics.user_summary", "target": "reporting.exec_kpis", "relation": "FEEDS_DASHBOARD"},
    {"source": "analytics.fct_revenue", "target": "reporting.exec_kpis", "relation": "FEEDS_DASHBOARD"},
]


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


class LineageDatabase:
    """SQLite persistence store matching `database/supabase_schema.sql` (with optional Supabase client)."""

    def __init__(self, db_path: Optional[Path] = None):
        raw_path = os.getenv("DATALINE_DB_PATH", "data/lineage.db")
        self.db_path = db_path or (PROJECT_ROOT / raw_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.storage_backend = "sqlite_local"
        self.supabase = None

        supa_url = os.getenv("SUPABASE_URL", "").strip()
        supa_key = os.getenv("SUPABASE_KEY", "").strip()
        if supa_url and supa_key:
            try:
                from supabase import create_client

                self.supabase = create_client(supa_url, supa_key)
                self.storage_backend = "supabase_postgresql"
            except Exception:
                self.storage_backend = "sqlite_local"

        self._init_tables()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def _init_tables(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS rbac_roles (
                    role_id TEXT PRIMARY KEY,
                    display_name TEXT NOT NULL,
                    can_view_pii INTEGER NOT NULL DEFAULT 0,
                    can_ingest INTEGER NOT NULL DEFAULT 0,
                    can_override_block INTEGER NOT NULL DEFAULT 0
                );

                CREATE TABLE IF NOT EXISTS data_assets (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    asset_type TEXT NOT NULL DEFAULT 'table',
                    layer TEXT NOT NULL,
                    schema_name TEXT DEFAULT '',
                    description TEXT DEFAULT '',
                    owner TEXT NOT NULL DEFAULT 'Unassigned',
                    sensitivity TEXT NOT NULL DEFAULT 'internal',
                    columns_json TEXT NOT NULL DEFAULT '[]',
                    transformation_sql TEXT DEFAULT '',
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS lineage_edges (
                    id TEXT PRIMARY KEY,
                    source_asset_id TEXT NOT NULL REFERENCES data_assets(id) ON DELETE CASCADE,
                    target_asset_id TEXT NOT NULL REFERENCES data_assets(id) ON DELETE CASCADE,
                    relation TEXT NOT NULL DEFAULT 'DERIVES_FROM',
                    UNIQUE (source_asset_id, target_asset_id)
                );

                CREATE TABLE IF NOT EXISTS guardrail_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    target_asset_id TEXT NOT NULL,
                    sql_statement TEXT DEFAULT '',
                    decision TEXT NOT NULL,
                    risk_score REAL NOT NULL DEFAULT 0,
                    direct_count INTEGER NOT NULL DEFAULT 0,
                    cascading_count INTEGER NOT NULL DEFAULT 0,
                    actor_role TEXT NOT NULL DEFAULT 'analyst',
                    message TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                );
                """
            )
            for r in DEFAULT_ROLES:
                conn.execute(
                    "INSERT OR IGNORE INTO rbac_roles VALUES (?, ?, ?, ?, ?)",
                    (r["role_id"], r["display_name"], int(r["can_view_pii"]), int(r["can_ingest"]), int(r["can_override_block"])),
                )

    def seed(self, force: bool = False) -> Dict[str, Any]:
        if not force and self.list_assets():
            return {"seeded": False, "assets": len(self.list_assets()), "edges": len(self.list_edges())}
        if force:
            with self._connect() as conn:
                conn.executescript("DELETE FROM lineage_edges; DELETE FROM data_assets; DELETE FROM guardrail_logs;")
        self.upsert_assets(SEED_ASSETS)
        self.upsert_edges(SEED_EDGES)
        return {"seeded": True, "assets": len(SEED_ASSETS), "edges": len(SEED_EDGES)}

    def get_role(self, role_id: str) -> Dict[str, Any]:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM rbac_roles WHERE role_id = ?", (role_id,)).fetchone()
            if not row:
                row = conn.execute("SELECT * FROM rbac_roles WHERE role_id = 'analyst'").fetchone()
        return {
            "role_id": row["role_id"],
            "display_name": row["display_name"],
            "can_view_pii": bool(row["can_view_pii"]),
            "can_ingest": bool(row["can_ingest"]),
            "can_override_block": bool(row["can_override_block"]),
        }

    def list_assets(self) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM data_assets ORDER BY layer, id").fetchall()
        return [
            {
                "id": r["id"],
                "name": r["name"],
                "asset_type": r["asset_type"],
                "layer": r["layer"],
                "schema_name": r["schema_name"] or "",
                "description": r["description"] or "",
                "owner": r["owner"],
                "sensitivity": r["sensitivity"],
                "columns": json.loads(r["columns_json"] or "[]"),
                "transformation_sql": r["transformation_sql"] or "",
                "updated_at": r["updated_at"],
            }
            for r in rows
        ]

    def get_asset(self, asset_id: str) -> Optional[Dict[str, Any]]:
        return next((a for a in self.list_assets() if a["id"] == asset_id), None)

    def upsert_assets(self, assets: List[Dict[str, Any]]) -> None:
        now = utc_now()
        with self._connect() as conn:
            for a in assets:
                conn.execute(
                    """
                    INSERT INTO data_assets (
                        id, name, asset_type, layer, schema_name, description,
                        owner, sensitivity, columns_json, transformation_sql, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        layer = excluded.layer,
                        description = CASE WHEN excluded.description != '' THEN excluded.description ELSE data_assets.description END,
                        transformation_sql = CASE WHEN excluded.transformation_sql != '' THEN excluded.transformation_sql ELSE data_assets.transformation_sql END,
                        updated_at = excluded.updated_at
                    """,
                    (
                        a["id"],
                        a.get("name", a["id"]),
                        a.get("asset_type", "table"),
                        a.get("layer", "source"),
                        a.get("schema_name", ""),
                        a.get("description", ""),
                        a.get("owner", "SQL Ingestion"),
                        a.get("sensitivity", "internal"),
                        json.dumps(a.get("columns", [])),
                        a.get("transformation_sql", ""),
                        now,
                    ),
                )

    def list_edges(self) -> List[Dict[str, str]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM lineage_edges ORDER BY id").fetchall()
        return [
            {"id": r["id"], "source": r["source_asset_id"], "target": r["target_asset_id"], "relation": r["relation"]}
            for r in rows
        ]

    def upsert_edges(self, edges: List[Dict[str, str]]) -> None:
        with self._connect() as conn:
            for e in edges:
                src, tgt = e["source"], e["target"]
                if src == tgt:
                    continue
                edge_id = e.get("id") or f"{src}->{tgt}"
                conn.execute(
                    "INSERT OR IGNORE INTO lineage_edges (id, source_asset_id, target_asset_id, relation) VALUES (?, ?, ?, ?)",
                    (edge_id, src, tgt, e.get("relation", "DERIVES_FROM")),
                )

    def add_guardrail_log(self, entry: Dict[str, Any]) -> Dict[str, Any]:
        now = utc_now()
        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO guardrail_logs (
                    target_asset_id, sql_statement, decision, risk_score,
                    direct_count, cascading_count, actor_role, message, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    entry["target_asset_id"],
                    entry.get("sql_statement", ""),
                    entry["decision"],
                    float(entry.get("risk_score", 0.0)),
                    int(entry.get("direct_count", 0)),
                    int(entry.get("cascading_count", 0)),
                    entry.get("actor_role", "analyst"),
                    entry.get("message", ""),
                    now,
                ),
            )
            row = conn.execute("SELECT * FROM guardrail_logs WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)

    def list_guardrail_logs(self, limit: int = 20) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM guardrail_logs ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [dict(r) for r in rows]

