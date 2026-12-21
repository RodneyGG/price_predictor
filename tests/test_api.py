"""Pytest suite for Bantay Presyo FastAPI endpoints and edge cases."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from api.index import app
from api.store import get_store

client = TestClient(app)


def _default_market_id() -> str:
    return client.get("/api/py/health").json()["default_market_id"]


def test_health_and_requirements_hygiene() -> None:
    res = client.get("/api/py/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["market_count"] == 109
    assert body["commodity_count"] == 32

    req_text = (Path(__file__).resolve().parent.parent / "requirements.txt").read_text(encoding="utf-8").lower()
    for forbidden in ("pandas", "numpy", "scikit-learn", "lightgbm", "xgboost", "catboost", "torch"):
        assert forbidden not in req_text, f"Heavy ML package found in root requirements.txt: {forbidden}"


def test_markets_and_prices_happy_path() -> None:
    m_res = client.get("/api/py/markets", params={"q": "Bulacan"})
    assert m_res.status_code == 200
    assert any(m["name"] == "Bulacan" for m in m_res.json()["markets"])

    default_id = _default_market_id()
    p_res = client.get("/api/py/prices", params={"market_id": default_id})
    assert p_res.status_code == 200
    p_body = p_res.json()
    assert p_body["summary"]["count"] == 32
    assert len(p_body["items"]) == 32

    veg_res = client.get("/api/py/prices", params={"market_id": default_id, "category": "Vegetables"})
    assert veg_res.status_code == 200
    assert veg_res.json()["summary"]["count"] > 0
    assert all(item["category"] == "Vegetables" for item in veg_res.json()["items"])


def test_history_and_metrics_endpoints() -> None:
    default_id = _default_market_id()
    h_res = client.get("/api/py/history", params={"market_id": default_id, "ticker": "rice"})
    assert h_res.status_code == 200
    h_body = h_res.json()
    assert len(h_body["points"]) == 24
    assert h_body["forecast"]["forecast"] > 0

    met_res = client.get("/api/py/metrics")
    assert met_res.status_code == 200
    met_body = met_res.json()
    assert len(met_body["commodities"]) == 32
    assert met_body["summary"]["upgraded_wins"]["selected_model"] > met_body["summary"]["colab_baseline_wins"]["selected_on_val"]
    assert "rice_traces" not in met_body
    assert met_body["trace_market"]["geo_id"] == default_id
    assert len(met_body["rice_trace"]) > 10

    all_markets = client.get("/api/py/markets").json()["markets"]
    other_market = next(m for m in all_markets if m["geo_id"] != default_id)
    other_met = client.get("/api/py/metrics", params={"market_id": other_market["geo_id"]})
    assert other_met.status_code == 200
    other_body = other_met.json()
    assert other_body["trace_market"]["geo_id"] == other_market["geo_id"]
    assert len(other_body["rice_trace"]) > 10
    assert "rice_traces" not in other_body


def test_basket_happy_path_and_merges_duplicates() -> None:
    default_id = _default_market_id()
    res = client.post(
        "/api/py/basket",
        json={
            "market_id": default_id,
            "items": [
                {"ticker": "rice", "qty": 5},
                {"ticker": "rice", "qty": 5},
                {"ticker": "eggs", "qty": 12},
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["items"]) == 2
    rice_row = next(r for r in body["items"] if r["ticker"] == "rice")
    assert rice_row["qty"] == 10.0
    assert body["forecast_total"] > 0
    assert body["low_total"] <= body["forecast_total"] <= body["high_total"]


def test_budget_happy_path_and_tiny_budget() -> None:
    default_id = _default_market_id()

    res = client.post("/api/py/budget", json={"market_id": default_id, "budget_php": 1000})
    assert res.status_code == 200
    body = res.json()
    assert body["budget_php"] == 1000.0
    assert body["suggested_total"] <= 1000.0
    assert body["remaining_php"] >= 0.0
    assert len(body["suggested_basket"]) > 0
    assert len(body["purchasing_power"]) == 32

    # Edge case: tiny budget (e.g. ₱5) must never crash or produce negative change
    tiny = client.post("/api/py/budget", json={"market_id": default_id, "budget_php": 5})
    assert tiny.status_code == 200
    tiny_body = tiny.json()
    assert tiny_body["suggested_total"] <= 5.0
    assert tiny_body["remaining_php"] >= 0.0
    assert len(tiny_body["purchasing_power"]) == 32


def test_unknown_market_or_ticker_returns_404() -> None:
    default_id = _default_market_id()
    assert client.get("/api/py/prices", params={"market_id": "gid_does_not_exist"}).status_code == 404
    assert client.get("/api/py/history", params={"market_id": default_id, "ticker": "dragonfruit"}).status_code == 404
    assert (
        client.post(
            "/api/py/basket",
            json={"market_id": "bad_market", "items": [{"ticker": "rice", "qty": 1}]},
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/py/basket",
            json={"market_id": default_id, "items": [{"ticker": "bad_item", "qty": 1}]},
        ).status_code
        == 404
    )
    assert (
        client.post("/api/py/budget", json={"market_id": "bad_market", "budget_php": 500}).status_code == 404
    )
    assert (
        client.post(
            "/api/py/budget", json={"market_id": default_id, "budget_php": 500, "tickers": ["bad_item"]}
        ).status_code
        == 404
    )
    assert client.get("/api/py/metrics", params={"market_id": "bad_market"}).status_code == 404


def test_invalid_quantities_and_budgets_return_422() -> None:
    default_id = _default_market_id()
    assert client.post("/api/py/basket", json={"market_id": default_id, "items": []}).status_code == 422
    assert (
        client.post(
            "/api/py/basket",
            json={"market_id": default_id, "items": [{"ticker": "rice", "qty": 0}]},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/py/basket",
            json={"market_id": default_id, "items": [{"ticker": "rice", "qty": -2}]},
        ).status_code
        == 422
    )
    assert client.post("/api/py/budget", json={"market_id": default_id, "budget_php": 0}).status_code == 422
    assert client.post("/api/py/budget", json={"market_id": default_id, "budget_php": -50}).status_code == 422

    # Raw JSON NaN/Infinity must be rejected with 422
    raw_nan = client.post(
        "/api/py/budget",
        content=json.dumps({"market_id": default_id, "budget_php": 100}).replace("100", "NaN"),
        headers={"Content-Type": "application/json"},
    )
    assert raw_nan.status_code == 422


def test_cwd_independence_for_artifact_loading(monkeypatch, tmp_path: Path) -> None:
    get_store.cache_clear()
    monkeypatch.chdir(tmp_path)
    res = client.get("/api/py/health")
    assert res.status_code == 200
    assert res.json()["market_count"] == 109


def test_predict_t2_linear_and_tree_and_validation() -> None:
    default_id = _default_market_id()

    # Decision Tree (rice) + Linear Regression (onions)
    for ticker, expected_method in [("rice", "Decision Tree"), ("onions", "Linear Regression")]:
        low_res = client.post(
            "/api/py/predict-t2",
            json={"market_id": default_id, "ticker": ticker, "price_t1": 40},
        )
        high_res = client.post(
            "/api/py/predict-t2",
            json={"market_id": default_id, "ticker": ticker, "price_t1": 60},
        )
        assert low_res.status_code == 200
        assert high_res.status_code == 200
        lb = low_res.json()
        hb = high_res.json()
        assert lb["method"] == expected_method
        assert lb["t2_month"] == "2027-01"
        assert 0 <= lb["low"] <= lb["forecast"] <= lb["high"]
        assert 0 <= hb["low"] <= hb["forecast"] <= hb["high"]
        assert hb["forecast"] > lb["forecast"]

    # 404 on unknown market or ticker
    assert (
        client.post(
            "/api/py/predict-t2", json={"market_id": "bad_market", "ticker": "rice", "price_t1": 50}
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/py/predict-t2", json={"market_id": default_id, "ticker": "dragonfruit", "price_t1": 50}
        ).status_code
        == 404
    )

    # 422 on invalid prices
    assert (
        client.post(
            "/api/py/predict-t2", json={"market_id": default_id, "ticker": "rice", "price_t1": 0}
        ).status_code
        == 422
    )
    raw_nan = client.post(
        "/api/py/predict-t2",
        content=json.dumps({"market_id": default_id, "ticker": "rice", "price_t1": 50}).replace("50", "NaN"),
        headers={"Content-Type": "application/json"},
    )
    assert raw_nan.status_code == 422
