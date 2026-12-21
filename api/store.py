"""Artifact loader and pure pricing/budget logic for Bantay Presyo API."""

from __future__ import annotations

import json
import math
import statistics
from functools import lru_cache
from pathlib import Path
from typing import Any

DATA_DIR = Path(__file__).resolve().parent / "data"

_MONTH_NAMES = (
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
)


def _next_month_info(ym: str) -> tuple[str, int, str]:
    year, month = (int(p) for p in ym.split("-"))
    if month == 12:
        year += 1
        month = 1
    else:
        month += 1
    return f"{year:04d}-{month:02d}", month, f"{_MONTH_NAMES[month - 1]} {year}"


def _safe_log_ratio(num: float | None, den: float | None) -> float | None:
    if num is None or den is None or num <= 0 or den <= 0:
        return None
    return math.log(num / den)


def _median_or_none(values: list[float]) -> float | None:
    if not values:
        return None
    return float(statistics.median(values))


class NotFoundError(KeyError):
    """Raised when a requested market or commodity does not exist."""


class DataStore:
    def __init__(self, data_dir: Path = DATA_DIR) -> None:
        self.data_dir = data_dir
        self.manifest: dict[str, Any] = self._load_json("manifest.json")
        self.markets: list[dict[str, Any]] = self._load_json("markets.json")
        self.commodities: list[dict[str, Any]] = self._load_json("commodities.json")
        self.forecasts: dict[str, dict[str, dict[str, Any]]] = self._load_json("forecasts.json")
        self.history: dict[str, Any] = self._load_json("history.json")
        self.metrics: dict[str, Any] = self._load_json("metrics.json")
        self.models: dict[str, dict[str, Any]] = self._load_json("models.json")

        self.markets_by_id = {m["geo_id"]: m for m in self.markets}
        self.commodities_by_ticker = {c["ticker"]: c for c in self.commodities}
        self._t1_context = self._build_t1_context()

    def _build_t1_context(self) -> dict[str, Any]:
        """Precompute cross-market t+1 medians used by What-If t+2 inference."""
        nat_prices: dict[str, list[float]] = {}
        nat_ret1: dict[str, list[float]] = {}
        nat_ret3: dict[str, list[float]] = {}
        reg_prices: dict[tuple[str, str], list[float]] = {}
        reg_ret1: dict[tuple[str, str], list[float]] = {}
        all_ret1: list[float] = []
        mkt_ret1: dict[str, dict[str, float]] = {}

        series = self.history.get("series", {})
        for gid, market in self.markets_by_id.items():
            region = market.get("region", "Philippines")
            mfc = self.forecasts.get(gid, {})
            m_hist = series.get(gid, {})
            m_rets: dict[str, float] = {}
            for ticker, fc in mfc.items():
                p_t1 = fc.get("forecast")
                if p_t1 is None or p_t1 <= 0:
                    continue
                nat_prices.setdefault(ticker, []).append(p_t1)
                reg_prices.setdefault((region, ticker), []).append(p_t1)

                hist_vals = m_hist.get(ticker, [])
                p_t = hist_vals[-1] if len(hist_vals) >= 1 else None
                p_tm2 = hist_vals[-3] if len(hist_vals) >= 3 else None

                r1 = _safe_log_ratio(p_t1, p_t)
                if r1 is not None:
                    nat_ret1.setdefault(ticker, []).append(r1)
                    reg_ret1.setdefault((region, ticker), []).append(r1)
                    all_ret1.append(r1)
                    m_rets[ticker] = r1

                r3 = _safe_log_ratio(p_t1, p_tm2)
                if r3 is not None:
                    nat_ret3.setdefault(ticker, []).append(r3)
            mkt_ret1[gid] = m_rets

        return {
            "nat_med_p": {k: float(statistics.median(v)) for k, v in nat_prices.items() if v},
            "nat_ret_1": {k: float(statistics.median(v)) for k, v in nat_ret1.items() if v},
            "nat_ret_3": {k: float(statistics.median(v)) for k, v in nat_ret3.items() if v},
            "reg_med_p": {k: float(statistics.median(v)) for k, v in reg_prices.items() if v},
            "reg_ret_1": {k: float(statistics.median(v)) for k, v in reg_ret1.items() if v},
            "basket_nat_ret_1": _median_or_none(all_ret1),
            "mkt_ret_1": mkt_ret1,
        }

    def _load_json(self, filename: str) -> Any:
        path = self.data_dir / filename
        with path.open("r", encoding="utf-8") as fh:
            return json.load(fh)

    def get_market(self, market_id: str) -> dict[str, Any]:
        market = self.markets_by_id.get(market_id)
        if not market:
            raise NotFoundError(f"Unknown market_id: {market_id}")
        return market

    def get_commodity(self, ticker: str) -> dict[str, Any]:
        item = self.commodities_by_ticker.get(ticker)
        if not item:
            raise NotFoundError(f"Unknown ticker: {ticker}")
        return item

    def search_markets(self, q: str | None = None) -> dict[str, Any]:
        markets = self.markets
        if q and q.strip():
            needle = q.strip().lower()
            markets = [
                m
                for m in markets
                if needle in m["name"].lower() or needle in m["region"].lower()
            ]
        return {
            "default_market_id": self.manifest["default_market_id"],
            "count": len(markets),
            "markets": markets,
        }

    def list_prices(
        self,
        market_id: str,
        category: str | None = None,
        q: str | None = None,
    ) -> dict[str, Any]:
        market = self.get_market(market_id)
        market_forecasts = self.forecasts.get(market_id, {})
        cat_filter = category.strip().lower() if category and category.strip() else None
        q_filter = q.strip().lower() if q and q.strip() else None

        items: list[dict[str, Any]] = []
        increases = 0
        decreases = 0
        unchanged = 0
        for meta in self.commodities:
            ticker = meta["ticker"]
            fc = market_forecasts.get(ticker)
            if not fc:
                continue
            if cat_filter and cat_filter != "all" and meta["category"].lower() != cat_filter:
                continue
            if q_filter and q_filter not in meta["name"].lower() and q_filter not in ticker.lower():
                continue

            if fc["delta"] > 0:
                increases += 1
            elif fc["delta"] < 0:
                decreases += 1
            else:
                unchanged += 1

            items.append({**meta, **fc})

        return {
            "market": market,
            "latest_month": self.manifest["latest_month"],
            "latest_label": self.manifest["latest_label"],
            "forecast_month": self.manifest["forecast_month"],
            "forecast_label": self.manifest["forecast_label"],
            "currency": self.manifest["currency"],
            "summary": {
                "count": len(items),
                "increases": increases,
                "decreases": decreases,
                "unchanged": unchanged,
            },
            "items": items,
        }

    def get_history(self, market_id: str, ticker: str) -> dict[str, Any]:
        market = self.get_market(market_id)
        commodity = self.get_commodity(ticker)
        market_fc = self.forecasts.get(market_id, {})
        fc = market_fc.get(ticker)
        if not fc:
            raise NotFoundError(f"Forecast unavailable for {ticker} in {market_id}")

        series_map = self.history.get("series", {}).get(market_id, {})
        values = series_map.get(ticker, [])
        months = self.history.get("months", [])
        points = [{"month": m, "price": v} for m, v in zip(months, values)]

        return {
            "market": market,
            "commodity": commodity,
            "points": points,
            "forecast": {
                "month": self.manifest["forecast_month"],
                **fc,
            },
        }

    def estimate_basket(self, market_id: str, items: list[dict[str, Any]]) -> dict[str, Any]:
        market = self.get_market(market_id)
        market_fc = self.forecasts.get(market_id, {})

        # Merge duplicate tickers cleanly
        merged: dict[str, float] = {}
        for entry in items:
            ticker = entry["ticker"]
            qty = float(entry["qty"])
            self.get_commodity(ticker)
            if ticker not in market_fc:
                raise NotFoundError(f"Forecast unavailable for {ticker} in {market_id}")
            merged[ticker] = merged.get(ticker, 0.0) + qty

        rows: list[dict[str, Any]] = []
        latest_total = 0.0
        forecast_total = 0.0
        low_total = 0.0
        high_total = 0.0

        for ticker, qty in merged.items():
            meta = self.get_commodity(ticker)
            fc = market_fc[ticker]
            latest_cost = fc["latest"] * qty
            forecast_cost = fc["forecast"] * qty
            low_cost = fc["low"] * qty
            high_cost = fc["high"] * qty

            latest_total += latest_cost
            forecast_total += forecast_cost
            low_total += low_cost
            high_total += high_cost

            rows.append(
                {
                    "ticker": ticker,
                    "name": meta["name"],
                    "unit": meta["unit"],
                    "category": meta["category"],
                    "qty": round(qty, 3),
                    "latest_unit_price": fc["latest"],
                    "forecast_unit_price": fc["forecast"],
                    "low_unit_price": fc["low"],
                    "high_unit_price": fc["high"],
                    "latest_cost": round(latest_cost, 2),
                    "forecast_cost": round(forecast_cost, 2),
                    "diff_php": round(forecast_cost - latest_cost, 2),
                    "method": fc["method"],
                }
            )

        diff_php = forecast_total - latest_total
        diff_pct = (diff_php / latest_total * 100.0) if latest_total > 0 else 0.0
        return {
            "market": market,
            "latest_label": self.manifest["latest_label"],
            "forecast_label": self.manifest["forecast_label"],
            "currency": self.manifest["currency"],
            "items": rows,
            "latest_total": round(latest_total, 2),
            "forecast_total": round(forecast_total, 2),
            "low_total": round(low_total, 2),
            "high_total": round(high_total, 2),
            "diff_php": round(diff_php, 2),
            "diff_pct": round(diff_pct, 2),
        }

    def estimate_budget(
        self,
        market_id: str,
        budget_php: float,
        tickers: list[str] | None = None,
    ) -> dict[str, Any]:
        market = self.get_market(market_id)
        market_fc = self.forecasts.get(market_id, {})

        if tickers:
            selected_metas = []
            seen: set[str] = set()
            for t in tickers:
                meta = self.get_commodity(t)
                if t not in seen:
                    selected_metas.append(meta)
                    seen.add(t)
        else:
            selected_metas = list(self.commodities)

        purchasing_power: list[dict[str, Any]] = []
        for meta in selected_metas:
            ticker = meta["ticker"]
            fc = market_fc.get(ticker)
            if not fc or fc["latest"] <= 0 or fc["forecast"] <= 0:
                continue
            latest_qty = budget_php / fc["latest"]
            forecast_qty = budget_php / fc["forecast"]
            purchasing_power.append(
                {
                    "ticker": ticker,
                    "name": meta["name"],
                    "unit": meta["unit"],
                    "category": meta["category"],
                    "latest_unit_price": fc["latest"],
                    "forecast_unit_price": fc["forecast"],
                    "latest_qty_affordable": round(latest_qty, 2),
                    "forecast_qty_affordable": round(forecast_qty, 2),
                    "qty_diff": round(forecast_qty - latest_qty, 2),
                    "pct_change": fc["pct_change"],
                }
            )

        # Build a practical staple wet-market basket strictly within budget_php
        staples = [
            m
            for m in self.commodities
            if m.get("staple_weight", 0.0) > 0 and m["ticker"] in market_fc
        ]
        total_weight = sum(float(m["staple_weight"]) for m in staples) or 1.0
        allocations: dict[str, float] = {}
        remaining = float(budget_php)

        for meta in staples:
            ticker = meta["ticker"]
            price = float(market_fc[ticker]["forecast"])
            if price <= 0:
                continue
            share = float(meta["staple_weight"]) / total_weight
            target_spend = budget_php * share
            step = 1.0 if meta["unit"] == "piece" else 0.25
            raw_qty = target_spend / price
            qty = math.floor(raw_qty / step) * step
            cost = qty * price
            if qty > 0 and cost <= remaining + 1e-9:
                allocations[ticker] = qty
                remaining = max(0.0, remaining - cost)

        # Top up with affordable staples in weight order so leftover cash is minimized cleanly
        for meta in sorted(staples, key=lambda m: float(m["staple_weight"]), reverse=True):
            ticker = meta["ticker"]
            price = float(market_fc[ticker]["forecast"])
            if price <= 0:
                continue
            step = 1.0 if meta["unit"] == "piece" else 0.25
            step_cost = step * price
            if step_cost <= remaining + 1e-9:
                extra_steps = math.floor((remaining + 1e-9) / step_cost)
                if extra_steps > 0:
                    allocations[ticker] = allocations.get(ticker, 0.0) + extra_steps * step
                    remaining = max(0.0, remaining - extra_steps * step_cost)

        suggested_basket: list[dict[str, Any]] = []
        suggested_total = 0.0
        suggested_latest_total = 0.0
        for meta in staples:
            ticker = meta["ticker"]
            qty = allocations.get(ticker, 0.0)
            if qty <= 0:
                continue
            fc = market_fc[ticker]
            cost_f = round(qty * float(fc["forecast"]), 2)
            cost_l = round(qty * float(fc["latest"]), 2)
            suggested_total += cost_f
            suggested_latest_total += cost_l
            suggested_basket.append(
                {
                    "ticker": ticker,
                    "name": meta["name"],
                    "unit": meta["unit"],
                    "qty": round(qty, 2),
                    "latest_unit_price": fc["latest"],
                    "forecast_unit_price": fc["forecast"],
                    "latest_cost": cost_l,
                    "forecast_cost": cost_f,
                }
            )

        # Guarantee rounding never produces negative remaining_php
        suggested_total = round(suggested_total, 2)
        if suggested_total > budget_php:
            suggested_total = round(budget_php, 2)
        remaining_php = round(max(0.0, budget_php - suggested_total), 2)
        suggested_latest_total = round(suggested_latest_total, 2)

        return {
            "market": market,
            "latest_label": self.manifest["latest_label"],
            "forecast_label": self.manifest["forecast_label"],
            "currency": self.manifest["currency"],
            "budget_php": round(budget_php, 2),
            "suggested_basket": suggested_basket,
            "suggested_total": suggested_total,
            "suggested_latest_total": suggested_latest_total,
            "suggested_diff_php": round(suggested_total - suggested_latest_total, 2),
            "remaining_php": remaining_php,
            "purchasing_power": purchasing_power,
        }

    def get_metrics(self, market_id: str | None = None) -> dict[str, Any]:
        target_id = market_id or self.manifest["default_market_id"]
        market = self.get_market(target_id)
        months = self.metrics.get("rice_trace_months", [])
        raw = self.metrics.get("rice_traces", {}).get(target_id)
        if raw and months:
            rice_trace = [
                {"month": m, "actual": a, "baseline": b, "upgraded": u}
                for m, a, b, u in zip(
                    months, raw.get("actual", []), raw.get("baseline", []), raw.get("upgraded", [])
                )
                if a is not None
            ]
        else:
            rice_trace = self.metrics.get("bulacan_rice_trace", [])

        return {
            "manifest": self.manifest,
            "split": self.metrics["split"],
            "summary": self.metrics["summary"],
            "commodities": self.metrics["commodities"],
            "trace_market": market,
            "rice_trace": rice_trace,
            "bulacan_rice_trace": self.metrics["bulacan_rice_trace"],
        }

    def predict_t2(self, market_id: str, ticker: str, price_t1: float) -> dict[str, Any]:
        market = self.get_market(market_id)
        commodity = self.get_commodity(ticker)
        fc = self.forecasts.get(market_id, {}).get(ticker)
        model = self.models.get(ticker)
        if not fc or not model:
            raise NotFoundError(f"Model unavailable for {ticker} in {market_id}")

        t1_month = self.manifest["forecast_month"]
        t1_label = self.manifest["forecast_label"]
        t2_month, t2_cal_month, t2_label = _next_month_info(t1_month)

        hist_vals = list(self.history.get("series", {}).get(market_id, {}).get(ticker, []))
        # Append user's hypothetical P(t+1) so index -1 = P(t+1), -2 = P(t), -3 = P(t-1), ...
        prices: list[float | None] = hist_vals + [float(price_t1)]

        def lag(k: int) -> float | None:
            idx = -k
            if abs(idx) > len(prices):
                return None
            return prices[idx]

        p_1 = lag(1)  # P(t+1)
        p_2 = lag(2)  # P(t)
        p_3 = lag(3)  # P(t-1)
        p_4 = lag(4)  # P(t-2)
        p_7 = lag(7)  # P(t-5)
        p_13 = lag(13)  # P(t-11)

        ret_1 = _safe_log_ratio(p_1, p_2)
        ret_2 = _safe_log_ratio(p_2, p_3)
        ret_3 = _safe_log_ratio(p_1, p_4)
        ret_6 = _safe_log_ratio(p_1, p_7)
        ret_12 = _safe_log_ratio(p_1, p_13)
        ret_accel = (ret_1 - ret_2) if (ret_1 is not None and ret_2 is not None) else None

        def log_ratio_ma(win: int) -> float | None:
            window = [v for v in prices[-win:] if v is not None and v > 0]
            if len(window) < max(2, win // 2) or p_1 is None or p_1 <= 0:
                return None
            mean_v = sum(window) / len(window)
            return _safe_log_ratio(p_1, mean_v)

        rets_series: list[float | None] = [
            _safe_log_ratio(prices[i], prices[i - 1]) for i in range(1, len(prices))
        ]

        def rolling_vol(win: int) -> float | None:
            valid = [r for r in rets_series[-win:] if r is not None]
            if len(valid) < max(2, win // 2):
                return None
            return float(statistics.stdev(valid))

        ang = 2.0 * math.pi * t2_cal_month / 12.0
        region = market.get("region", "Philippines")
        ctx = self._t1_context

        mkt_rets = dict(ctx["mkt_ret_1"].get(market_id, {}))
        if ret_1 is not None:
            mkt_rets[ticker] = ret_1

        feat_map: dict[str, float | None] = {
            "ret_1": ret_1,
            "ret_2": ret_2,
            "ret_3": ret_3,
            "ret_6": ret_6,
            "ret_12": ret_12,
            "ret_accel": ret_accel,
            "log_ratio_ma3": log_ratio_ma(3),
            "log_ratio_ma6": log_ratio_ma(6),
            "log_ratio_ma12": log_ratio_ma(12),
            "vol_3": rolling_vol(3),
            "vol_6": rolling_vol(6),
            "sin_m1": math.sin(ang),
            "cos_m1": math.cos(ang),
            "sin_m2": math.sin(2.0 * ang),
            "cos_m2": math.cos(2.0 * ang),
            "nat_ret_1": ctx["nat_ret_1"].get(ticker),
            "nat_ret_3": ctx["nat_ret_3"].get(ticker),
            "reg_ret_1": ctx["reg_ret_1"].get((region, ticker)),
            "gap_vs_nat": _safe_log_ratio(p_1, ctx["nat_med_p"].get(ticker)),
            "gap_vs_reg": _safe_log_ratio(p_1, ctx["reg_med_p"].get((region, ticker))),
            "basket_nat_ret_1": ctx["basket_nat_ret_1"],
            "basket_mkt_ret_1": _median_or_none(list(mkt_rets.values())),
            "has_source_lag_1": 1.0,
        }

        features = model["features"]
        medians = model["medians"]
        imputed: list[float] = []
        for idx, name in enumerate(features):
            raw_val = feat_map.get(name)
            if raw_val is None or not math.isfinite(raw_val):
                imputed.append(float(medians[idx]))
            else:
                imputed.append(float(raw_val))

        if model["method"] == "Linear Regression":
            means = model["means"]
            scales = model["scales"]
            coefs = model["coefs"]
            intercept = float(model["intercept"])
            pred_ret = intercept
            for i, x in enumerate(imputed):
                sc = float(scales[i]) if float(scales[i]) != 0.0 else 1.0
                pred_ret += ((x - float(means[i])) / sc) * float(coefs[i])
        else:
            feat_idx = model["feature"]
            thresh = model["threshold"]
            left = model["children_left"]
            right = model["children_right"]
            values = model["value"]
            node = 0
            while feat_idx[node] >= 0:
                if imputed[feat_idx[node]] <= thresh[node]:
                    node = left[node]
                else:
                    node = right[node]
            pred_ret = float(values[node])

        q90 = float(model["q90_log"])

        def reconstruct(log_ret: float) -> float:
            clipped = max(-0.5, min(0.5, log_ret))
            return max(0.0, float(price_t1) * math.exp(clipped))

        fore = round(reconstruct(pred_ret), 2)
        lo = round(max(0.0, min(reconstruct(pred_ret - q90), fore)), 2)
        hi = round(max(reconstruct(pred_ret + q90), fore), 2)
        latest_p = round(float(fc["latest"]), 2)
        t1_in = round(float(price_t1), 2)
        delta_t1 = round(fore - t1_in, 2)
        pct_t1 = round((delta_t1 / t1_in * 100.0) if t1_in > 0 else 0.0, 2)
        delta_latest = round(fore - latest_p, 2)
        pct_latest = round((delta_latest / latest_p * 100.0) if latest_p > 0 else 0.0, 2)

        return {
            "market": market,
            "commodity": commodity,
            "latest_month": self.manifest["latest_month"],
            "latest_label": self.manifest["latest_label"],
            "latest_price": latest_p,
            "t1_month": t1_month,
            "t1_label": t1_label,
            "t1_model_forecast": round(float(fc["forecast"]), 2),
            "t1_input_price": t1_in,
            "t2_month": t2_month,
            "t2_label": t2_label,
            "forecast": fore,
            "low": lo,
            "high": hi,
            "delta_vs_t1": delta_t1,
            "pct_vs_t1": pct_t1,
            "delta_vs_latest": delta_latest,
            "pct_vs_latest": pct_latest,
            "method": model["method"],
        }


@lru_cache(maxsize=1)
def get_store() -> DataStore:
    return DataStore()
