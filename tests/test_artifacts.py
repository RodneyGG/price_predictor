"""Artifact contract and Colab Pro notebook syntax tests."""

from __future__ import annotations

import ast
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "api" / "data"
NB_PATH = ROOT / "notebooks" / "bantay_presyo_colab_pro.ipynb"


def _load(name: str):
    path = DATA_DIR / name
    assert path.exists(), f"Missing artifact: {path}"
    return json.loads(path.read_text(encoding="utf-8"))


def test_all_artifacts_exist_and_respect_contract() -> None:
    manifest = _load("manifest.json")
    markets = _load("markets.json")
    commodities = _load("commodities.json")
    forecasts = _load("forecasts.json")
    history = _load("history.json")
    metrics = _load("metrics.json")

    assert manifest["currency"] == "PHP"
    assert manifest["market_count"] == 109
    assert manifest["commodity_count"] == 32
    assert len(markets) == 109
    assert len(commodities) == 32
    categories = {c["category"] for c in commodities}
    assert "Meat, Poultry & Eggs" in categories
    assert "Meat & Poultry" not in categories

    market_ids = {m["geo_id"] for m in markets}
    assert manifest["default_market_id"] in market_ids
    bulacan = next(m for m in markets if m["name"] == "Bulacan")
    assert bulacan["geo_id"] == manifest["default_market_id"]

    # Forecasts: 109 x 32 entries with sane interval ordering and strictly LR/DT methods
    allowed_methods = {"Linear Regression", "Decision Tree"}
    total_entries = 0
    for gid, items in forecasts.items():
        assert gid in market_ids
        for ticker, entry in items.items():
            total_entries += 1
            assert 0 <= entry["low"] <= entry["forecast"] <= entry["high"], (
                f"Invalid interval for {gid}/{ticker}: {entry}"
            )
            assert entry["latest"] >= 0
            assert entry["method"] in allowed_methods, f"Unexpected method: {entry['method']}"
    assert total_entries == 109 * 32

    # History: 24 months window
    assert len(history["months"]) == 24
    assert manifest["default_market_id"] in history["series"]
    assert len(history["series"][manifest["default_market_id"]]["rice"]) == 24

    # Metrics: strictly Linear Regression or Decision Tree and improves on raw baseline
    summary = metrics["summary"]
    assert summary["total_commodities"] == 32
    assert summary["held_out_rows"] > 100_000
    assert summary["upgraded_wins"]["selected_model"] >= summary["colab_baseline_wins"]["selected_on_val"]
    assert len(metrics["commodities"]) == 32
    assert all(c["upgraded_method"] in allowed_methods for c in metrics["commodities"])
    assert len(metrics["bulacan_rice_trace"]) > 10
    assert len(metrics["rice_trace_months"]) > 10
    assert len(metrics["rice_traces"]) == 109

    models = _load("models.json")
    assert len(models) == 32
    for ticker, m in models.items():
        assert m["method"] in allowed_methods, f"Unexpected model method for {ticker}: {m['method']}"
        assert len(m["features"]) == len(m["medians"]) > 0
        assert m["q90_log"] > 0
        if m["method"] == "Linear Regression":
            assert len(m["coefs"]) == len(m["features"])
            assert len(m["means"]) == len(m["features"])
            assert len(m["scales"]) == len(m["features"])
            assert isinstance(m["intercept"], (int, float))
        else:
            assert len(m["feature"]) == len(m["threshold"]) == len(m["value"]) > 0


def test_total_artifact_bundle_size_under_vercel_budget() -> None:
    total_bytes = sum(p.stat().st_size for p in DATA_DIR.glob("*.json"))
    assert total_bytes < 15 * 1024 * 1024, f"Artifacts too large: {total_bytes} bytes"


def test_colab_notebook_is_valid_nbformat4_and_python_parses() -> None:
    assert NB_PATH.exists(), f"Missing notebook: {NB_PATH}"
    nb = json.loads(NB_PATH.read_text(encoding="utf-8"))
    assert nb["nbformat"] == 4
    code_cells = [c for c in nb["cells"] if c["cell_type"] == "code"]
    assert len(code_cells) >= 5

    full_src = "\n".join("".join(c["source"]) for c in code_cells)
    assert "LinearRegression" in full_src
    assert "DecisionTreeRegressor" in full_src
    assert "score_predictions" in full_src
    assert "r2_score" in full_src
    for forbidden in ("lightgbm", "xgboost", "catboost"):
        assert forbidden not in full_src.lower(), f"Forbidden model library in notebook: {forbidden}"

    for idx, cell in enumerate(code_cells):
        src = "".join(cell["source"])
        cleaned_lines = [
            line for line in src.splitlines() if not line.lstrip().startswith(("!", "%"))
        ]
        cleaned = "\n".join(cleaned_lines)
        try:
            ast.parse(cleaned)
        except SyntaxError as exc:
            raise AssertionError(f"SyntaxError in notebook code cell {idx}: {exc}") from exc
