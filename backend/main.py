"""
DataLine FastAPI Backend Service (First Working Draft).
Directly wires Azizi's `Python Scripts/Graphing.py` and `Python Scripts/GuardRail.py`
to the SQLite/Supabase database layer (`backend/database.py`) for the React Flow UI.
"""
from __future__ import annotations

import copy
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional

import networkx as nx
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.database import LineageDatabase

from pydantic import BaseModel
from backend.SaveState import save_version, list_versions, load_version, delete_version

# Import Azizi's prototype scripts directly
SCRIPTS_DIR = Path(__file__).resolve().parent.parent / "Python Scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import Graphing  # noqa: E402
import GuardRail  # noqa: E402

LAYER_X = {"source": 60, "transformation": 410, "warehouse": 760, "consumption": 1110}


class SQLParseRequest(BaseModel):
    sql: str = Field(..., min_length=5)
    dialect: str = "postgres"
    persist: bool = True
    actor_role: str = "admin"


class GuardrailRequest(BaseModel):
    target_node: Optional[str] = None
    sql: Optional[str] = None
    dialect: str = "postgres"
    actor_role: str = "analyst"

class SaveStateRequest(BaseModel):
    tree_id: str
    nodes: list
    edges: list
    label: str = "Manual"

class AddAssetRequest(BaseModel):
    id: str = Field(..., min_length=1)
    layer: str = "source"
    asset_type: str = "table"
    description: str = ""
    connect_from: Optional[str] = None
    connect_to: Optional[str] = None

def _infer_layer_and_type(name: str, is_source: bool) -> tuple[str, str]:
    lower = name.lower()
    if any(k in lower for k in ("report", "dashboard", "kpi", "bi.")):
        return "consumption", "dashboard"
    if any(k in lower for k in ("analytics", "mart", "dim_", "fct_", "summary", "warehouse")):
        return "warehouse", "warehouse"
    if any(k in lower for k in ("stg", "clean", "stage", "etl")):
        return "transformation", "pipeline"
    return ("source", "database") if is_source else ("warehouse", "table")


def _mask_asset_if_needed(asset: Dict[str, Any], can_view_pii: bool) -> Dict[str, Any]:
    """Simple RBAC data masking: redacts PII column samples for non-admin roles."""
    item = copy.deepcopy(asset)
    masked_any = False
    for col in item.get("columns", []):
        if col.get("is_pii") and not can_view_pii:
            sample = str(col.get("sample", ""))
            col["sample"] = f"{sample[0]}***@masked.pii" if "@" in sample else "[REDACTED PII]"
            col["masked"] = True
            masked_any = True
        else:
            col["masked"] = False
    item["masking_applied"] = masked_any
    return item


def _build_nx_graph(assets: List[Dict[str, Any]], edges: List[Dict[str, str]]) -> nx.DiGraph:
    g = nx.DiGraph()
    for a in assets:
        g.add_node(a["id"], **a)
    for e in edges:
        if e["source"] in g and e["target"] in g:
            g.add_edge(e["source"], e["target"], relation=e.get("relation", "DERIVES_FROM"))
    return g


def _serialize_react_flow(assets: List[Dict[str, Any]], edges: List[Dict[str, str]]) -> Dict[str, Any]:
    g = _build_nx_graph(assets, edges)
    buckets: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for a in assets:
        buckets[a.get("layer", "source")].append(a)

    nodes = []
    for layer, items in buckets.items():
        x = LAYER_X.get(layer, 60)
        for idx, asset in enumerate(sorted(items, key=lambda a: a["id"])):
            nid = asset["id"]
            nodes.append(
                {
                    "id": nid,
                    "type": "lineageNode",
                    "position": {"x": x, "y": 60 + idx * 140},
                    "data": {
                        **asset,
                        "upstream_count": len(nx.ancestors(g, nid)),
                        "downstream_count": len(nx.descendants(g, nid)),
                    },
                }
            )

    rf_edges = [
        {"id": e["id"], "source": e["source"], "target": e["target"], "label": e.get("relation", "DERIVES_FROM")}
        for e in edges
        if e["source"] in g and e["target"] in g
    ]

    return {
        "nodes": nodes,
        "edges": rf_edges,
        "metrics": {
            "node_count": g.number_of_nodes(),
            "edge_count": g.number_of_edges(),
            "is_dag": nx.is_directed_acyclic_graph(g) if g.number_of_nodes() else True,
            "pii_assets": sum(1 for a in assets if a.get("sensitivity") == "pii"),
        },
    }


def create_app(db_path: Optional[Path] = None) -> FastAPI:
    db = LineageDatabase(db_path=db_path)
    db.seed()

    app = FastAPI(title="DataLine — Data Lineage & Impact Analysis API", version="0.1.0-draft")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.state.db = db

    @app.get("/health")
    async def health():
        return {"status": "ok", "storage_backend": db.storage_backend}

    @app.get("/api/graph")
    async def get_graph(role: str = Query(default="admin")):
        role_policy = db.get_role(role)
        assets = [_mask_asset_if_needed(a, role_policy["can_view_pii"]) for a in db.list_assets()]
        edges = db.list_edges()
        return {
            **_serialize_react_flow(assets, edges),
            "active_role": role_policy,
            "storage_backend": db.storage_backend,
        }

    @app.get("/api/assets/{asset_id:path}")
    async def get_asset_detail(asset_id: str, role: str = Query(default="admin")):
        asset = db.get_asset(asset_id)
        if not asset:
            raise HTTPException(status_code=404, detail=f"Asset '{asset_id}' not found.")
        role_policy = db.get_role(role)
        g = _build_nx_graph(db.list_assets(), db.list_edges())
        upstream = sorted(list(nx.ancestors(g, asset_id)))
        downstream = sorted(list(nx.descendants(g, asset_id)))
        return {
            "asset": _mask_asset_if_needed(asset, role_policy["can_view_pii"]),
            "upstream": upstream,
            "downstream": downstream,
            "active_role": role_policy,
        }

    @app.post("/api/lineage/parse")
    async def parse_sql(payload: SQLParseRequest):
        role_policy = db.get_role(payload.actor_role)
        if payload.persist and not role_policy["can_ingest"]:
            raise HTTPException(status_code=403, detail=f"Role '{role_policy['display_name']}' cannot ingest SQL.")
        try:
            nx_graph = Graphing.build_lineage_graph(payload.sql, dialect=payload.dialect)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))

        new_assets = []
        for node_id in nx_graph.nodes():
            layer, asset_type = _infer_layer_and_type(node_id, is_source=nx_graph.in_degree(node_id) == 0)
            new_assets.append(
                {
                    "id": node_id,
                    "name": node_id,
                    "asset_type": asset_type,
                    "layer": layer,
                    "schema_name": node_id.split(".")[0] if "." in node_id else "public",
                    "description": f"Parsed via SQLGlot ({payload.dialect}).",
                    "owner": role_policy["display_name"],
                    "sensitivity": "internal",
                    "columns": [],
                    "transformation_sql": payload.sql.strip() if nx_graph.in_degree(node_id) > 0 else "",
                }
            )
        new_edges = [
            {"id": f"{u}->{v}", "source": u, "target": v, "relation": attrs.get("relation", "DERIVES_FROM")}
            for u, v, attrs in nx_graph.edges(data=True)
        ]

        if payload.persist and new_assets:
            db.upsert_assets(new_assets)
            db.upsert_edges(new_edges)

        return {"added_nodes": len(new_assets), "added_edges": len(new_edges), **_serialize_react_flow(new_assets, new_edges)}

    @app.post("/api/guardrail/simulate")
    async def simulate_guardrail(payload: GuardrailRequest):
        g = _build_nx_graph(db.list_assets(), db.list_edges())
        target = payload.target_node

        if payload.sql and payload.sql.strip():
            targets = GuardRail.detect_destructive_targets(payload.sql, dialect=payload.dialect)
            if not targets:
                raise HTTPException(status_code=400, detail="No destructive SQL target found (use DROP, TRUNCATE, DELETE, or ALTER DROP).")
            target = targets[0]

        if not target or target not in g:
            raise HTTPException(status_code=404, detail=f"Target asset '{target}' not found in lineage graph.")

        report = GuardRail.evaluate_deletion_guardrail(g, target_node=target)
        data = report.model_dump()
        data["decision"] = report.decision.value

        db.add_guardrail_log(
            {
                "target_asset_id": target,
                "sql_statement": payload.sql or f"DROP TABLE {target};",
                "decision": data["decision"],
                "risk_score": data["risk_score"],
                "direct_count": len(data["direct_dependents"]),
                "cascading_count": len(data["cascading_dependents"]),
                "actor_role": payload.actor_role,
                "message": data["message"],
            }
        )
        return data

    @app.get("/api/guardrail/logs")
    async def get_guardrail_logs():
        return {"logs": db.list_guardrail_logs(limit=20)}

    @app.post("/api/demo/reset")
    async def reset_demo():
        return db.seed(force=True)

    @app.post("/api/demo/reset")
    async def reset_demo():
        return db.seed(force=True)

    # Save State Routes
    @app.post("/api/states/save")
    async def api_save_state(req: SaveStateRequest):
        return save_version(req.tree_id, req.nodes, req.edges, req.label)

    @app.get("/api/states/list/{tree_id}")
    async def api_list_states(tree_id: str):
        return list_versions(tree_id)

    @app.get("/api/states/load/{tree_id}/{version_id}")
    async def api_load_state(tree_id: str, version_id: str):
        data = load_version(tree_id, version_id)
        if not data:
            raise HTTPException(status_code=404, detail="Version not found")
        return data

    @app.delete("/api/states/delete/{tree_id}/{version_id}")
    async def api_delete_state(tree_id: str, version_id: str):
        deleted = delete_version(tree_id, version_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Version not found")
        return {"status": "deleted", "version_id": version_id}

    #ADD/delete Assets
    @app.post("/api/assets")
    async def add_asset(payload: AddAssetRequest):
        new_asset = {
            "id": payload.id,
            "name": payload.id,
            "asset_type": payload.asset_type,
            "layer": payload.layer,
            "schema_name": payload.id.split(".")[0] if "." in payload.id else "public",
            "description": payload.description or "Manually added asset.",
            "owner": "Manual",
            "sensitivity": "internal",
            "columns": [],
            "transformation_sql": "",
        }
        db.upsert_assets([new_asset])

        new_edges = []
        if payload.connect_from:
            new_edges.append({
                "id": f"{payload.connect_from}->{payload.id}",
                "source": payload.connect_from,
                "target": payload.id,
                "relation": "DERIVES_FROM",
            })
        if payload.connect_to:
            new_edges.append({
                "id": f"{payload.id}->{payload.connect_to}",
                "source": payload.id,
                "target": payload.connect_to,
                "relation": "DERIVES_FROM",
            })
        if new_edges:
            db.upsert_edges(new_edges)

        return {"status": "added", "asset": new_asset}

    @app.delete("/api/assets/{asset_id:path}")
    async def delete_asset(asset_id: str):
        if hasattr(db, "delete_asset"):
            db.delete_asset(asset_id)
        return {"status": "deleted", "id": asset_id}

    return app


app = create_app()

if __name__ == "__main__":
    import uvicorn

    uvicorn.run("backend.main:app", host="127.0.0.1", port=8000, reload=True)
