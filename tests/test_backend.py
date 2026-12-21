"""
Backend Test Suite for DataLine (First Working Draft).
Verifies Azizi's Graphing.py & GuardRail.py scripts, the SQLite database layer,
RBAC PII masking, and FastAPI endpoints.
"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "Python Scripts"))

import Graphing  # noqa: E402
import GuardRail  # noqa: E402
from backend.main import create_app  # noqa: E402


@pytest.fixture()
def client(tmp_path: Path) -> TestClient:
    return TestClient(create_app(db_path=tmp_path / "test.db"))


def test_graphing_parses_sql_and_excludes_ctes():
    sql = """
    CREATE TABLE analytics.user_summary AS
    WITH active_users AS (SELECT user_id, email FROM raw.users)
    SELECT a.user_id, COUNT(o.order_id) AS total_orders
    FROM active_users a
    JOIN raw.orders o ON a.user_id = o.user_id
    GROUP BY a.user_id;
    """
    g = Graphing.build_lineage_graph(sql)
    assert g.has_edge("raw.users", "analytics.user_summary")
    assert g.has_edge("raw.orders", "analytics.user_summary")
    assert "active_users" not in g.nodes()


def test_guardrail_detects_destructive_sql_and_scores_risk():
    targets = GuardRail.detect_destructive_targets("DROP TABLE raw.users; TRUNCATE TABLE analytics.fct_revenue;")
    assert set(targets) == {"raw.users", "analytics.fct_revenue"}

    g = Graphing.build_lineage_graph(
        "CREATE TABLE stg.u AS SELECT * FROM raw.users; CREATE TABLE reporting.kpi AS SELECT * FROM stg.u;"
    )
    high = GuardRail.evaluate_deletion_guardrail(g, "raw.users")
    safe = GuardRail.evaluate_deletion_guardrail(g, "reporting.kpi")
    assert high.risk_score > 0
    assert safe.decision == GuardRail.GuardrailDecision.AUTO_APPROVE


def test_api_graph_and_pii_masking(client: TestClient):
    res_admin = client.get("/api/assets/raw.users?role=admin")
    res_analyst = client.get("/api/assets/raw.users?role=analyst")
    assert res_admin.status_code == 200 and res_analyst.status_code == 200
    assert res_admin.json()["asset"]["masking_applied"] is False
    assert res_analyst.json()["asset"]["masking_applied"] is True


def test_api_parse_sql_and_guardrail_simulation(client: TestClient):
    parse_res = client.post(
        "/api/lineage/parse",
        json={
            "sql": "CREATE TABLE reporting.churn_view AS SELECT * FROM analytics.user_summary;",
            "actor_role": "engineer",
        },
    )
    assert parse_res.status_code == 200
    assert parse_res.json()["added_edges"] == 1

    sim_res = client.post(
        "/api/guardrail/simulate",
        json={"sql": "DROP TABLE raw.users;", "actor_role": "analyst"},
    )
    assert sim_res.status_code == 200
    body = sim_res.json()
    assert body["decision"] == "BLOCKED"
    assert body["risk_score"] >= 65.0
