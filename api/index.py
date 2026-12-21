"""FastAPI entrypoint for Vercel Python serverless and local uvicorn."""

from __future__ import annotations

import math

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from api.store import NotFoundError, get_store

app = FastAPI(
    title="Bantay Presyo API",
    description="Philippine wet-market food price forecasts powered by World Bank RTFP data.",
    version="1.0.0",
)


def _sanitize_for_json(value: object) -> object:
    if isinstance(value, float) and not math.isfinite(value):
        return str(value)
    if isinstance(value, dict):
        return {k: _sanitize_for_json(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_sanitize_for_json(v) for v in value]
    return value


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": _sanitize_for_json(exc.errors())})

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class BasketItemInput(BaseModel):
    ticker: str = Field(min_length=1, max_length=64)
    qty: float = Field(gt=0, le=10000)

    @field_validator("qty")
    @classmethod
    def qty_must_be_finite(cls, v: float) -> float:
        if not math.isfinite(v):
            raise ValueError("qty must be finite")
        return v


class BasketRequest(BaseModel):
    market_id: str = Field(min_length=1, max_length=64)
    items: list[BasketItemInput] = Field(min_length=1, max_length=64)


class BudgetRequest(BaseModel):
    market_id: str = Field(min_length=1, max_length=64)
    budget_php: float = Field(gt=0, le=1_000_000)
    tickers: list[str] | None = Field(default=None, max_length=64)

    @field_validator("budget_php")
    @classmethod
    def budget_must_be_finite(cls, v: float) -> float:
        if not math.isfinite(v):
            raise ValueError("budget_php must be finite")
        return v


class PredictT2Request(BaseModel):
    market_id: str = Field(min_length=1, max_length=64)
    ticker: str = Field(min_length=1, max_length=64)
    price_t1: float = Field(gt=0, le=100_000)

    @field_validator("price_t1")
    @classmethod
    def price_must_be_finite(cls, v: float) -> float:
        if not math.isfinite(v):
            raise ValueError("price_t1 must be finite")
        return v


@app.get("/api/py/health")
def health() -> dict:
    store = get_store()
    return {
        "status": "ok",
        "release": store.manifest["release"],
        "latest_month": store.manifest["latest_month"],
        "forecast_month": store.manifest["forecast_month"],
        "forecast_label": store.manifest["forecast_label"],
        "market_count": store.manifest["market_count"],
        "commodity_count": store.manifest["commodity_count"],
        "default_market_id": store.manifest["default_market_id"],
        "model_pipeline": store.manifest["model_pipeline"],
    }


@app.get("/api/py/markets")
def markets(q: str | None = Query(default=None, max_length=100)) -> dict:
    return get_store().search_markets(q)


@app.get("/api/py/commodities")
def commodities() -> dict:
    items = get_store().commodities
    return {"count": len(items), "commodities": items}


@app.get("/api/py/prices")
def prices(
    market_id: str | None = Query(default=None, max_length=64),
    category: str | None = Query(default=None, max_length=64),
    q: str | None = Query(default=None, max_length=100),
) -> dict:
    store = get_store()
    target_id = market_id or store.manifest["default_market_id"]
    try:
        return store.list_prices(target_id, category=category, q=q)
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/py/history")
def history(
    market_id: str = Query(min_length=1, max_length=64),
    ticker: str = Query(min_length=1, max_length=64),
) -> dict:
    try:
        return get_store().get_history(market_id, ticker)
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/py/basket")
def basket(payload: BasketRequest) -> dict:
    try:
        return get_store().estimate_basket(
            payload.market_id,
            [item.model_dump() for item in payload.items],
        )
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/py/budget")
def budget(payload: BudgetRequest) -> dict:
    try:
        return get_store().estimate_budget(
            payload.market_id,
            payload.budget_php,
            tickers=payload.tickers,
        )
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/py/metrics")
def metrics(market_id: str | None = Query(default=None, max_length=64)) -> dict:
    try:
        return get_store().get_metrics(market_id)
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/py/predict-t2")
def predict_t2(payload: PredictT2Request) -> dict:
    try:
        return get_store().predict_t2(
            payload.market_id,
            payload.ticker,
            payload.price_t1,
        )
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
