import json
import uuid
from datetime import datetime, timezone
from pathlib import Path

# Creates a 'saved_trees' folder in your project root if it doesn't exist
SAVE_DIR = Path("saved_trees")
SAVE_DIR.mkdir(exist_ok=True)


def save_version(tree_id: str, nodes: list, edges: list, label: str = "Auto-save") -> dict:
    """Packages nodes/edges into a versioned JSON file and returns the metadata."""
    version_id = str(uuid.uuid4())
    timestamp = datetime.now(timezone.utc).isoformat()

    snapshot = {
        "version_id": version_id,
        "tree_id": tree_id,
        "label": label,
        "created_at": timestamp,
        "nodes": nodes,
        "edges": edges,
    }

    # Save as saved_trees/<tree_id>_<version_id>.json
    file_path = SAVE_DIR / f"{tree_id}_{version_id}.json"
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(snapshot, f, indent=2)

    return {
        "version_id": version_id,
        "tree_id": tree_id,
        "label": label,
        "created_at": timestamp,
    }


def list_versions(tree_id: str) -> list:
    """Returns metadata for all saved versions of a tree, newest first."""
    versions = []

    for file_path in SAVE_DIR.glob(f"{tree_id}_*.json"):
        with open(file_path, "r", encoding="utf-8") as f:
            data = json.load(f)
            versions.append({
                "version_id": data["version_id"],
                "label": data["label"],
                "created_at": data["created_at"],
            })

    # Sort newest to oldest
    versions.sort(key=lambda x: x["created_at"], reverse=True)
    return versions


def load_version(tree_id: str, version_id: str) -> dict | None:
    """Loads the full nodes and edges for a specific version."""
    file_path = SAVE_DIR / f"{tree_id}_{version_id}.json"
    if not file_path.exists():
        return None

    with open(file_path, "r", encoding="utf-8") as f:
        return json.load(f)


def delete_version(tree_id: str, version_id: str) -> bool:
    """Deletes a specific saved version JSON file. Returns True if deleted."""
    file_path = SAVE_DIR / f"{tree_id}_{version_id}.json"
    if not file_path.exists():
        return False
    file_path.unlink()
    return True