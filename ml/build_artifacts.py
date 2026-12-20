"""Train upgraded log-return models and emit compact JSON artifacts for Vercel/FastAPI."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from itertools import product
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import HuberRegressor, LinearRegression, Ridge
from sklearn.metrics import mean_absolute_error
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeRegressor

# Allow running either as `python ml/build_artifacts.py` or `python -m ml.build_artifacts`
if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from ml.features import (
    BASE_CATEGORICAL,
    BASE_FEATURES,
    BASE_LAGS,
    NUMERIC_ENGINEERED_FEATURES,
    RELEASE,
    build_all_panels,
    commodity_metadata,
    get_split_cutoffs,
    load_world_bank_data,
    reconstruct_price,
    split_by_date,
)

try:
    from lightgbm import LGBMRegressor

    HAS_LGBM = True
except ImportError:
    HAS_LGBM = False

OUT_DIR = Path(__file__).resolve().parent.parent / "api" / "data"
TREE_OPTIONS = list(product([4, 8, 12], [20, 60, 120]))
SHRINK_GRID = [0.0, 0.25, 0.5, 0.75, 1.0]


def _make_base_preprocessor(*, scale_prices: bool) -> ColumnTransformer:
    price_tf = StandardScaler() if scale_prices else "passthrough"
    return ColumnTransformer(
        [
            ("categories", OneHotEncoder(handle_unknown="ignore", drop="first"), BASE_CATEGORICAL),
            ("prices", price_tf, BASE_LAGS),
        ]
    )


def _make_linear_return_preprocessor() -> ColumnTransformer:
    num_pipe = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    return ColumnTransformer(
        [
            ("categories", OneHotEncoder(handle_unknown="ignore", drop="first"), BASE_CATEGORICAL),
            ("nums", num_pipe, NUMERIC_ENGINEERED_FEATURES),
        ]
    )


def _make_l1_booster(seed: int = 42, is_global: bool = False):
    if HAS_LGBM:
        return LGBMRegressor(
            objective="regression_l1",
            n_estimators=550 if is_global else 260,
            learning_rate=0.04 if is_global else 0.03,
            num_leaves=31 if is_global else 15,
            min_child_samples=80 if is_global else 50,
            subsample=0.8,
            subsample_freq=1,
            colsample_bytree=0.8,
            reg_alpha=0.1,
            reg_lambda=1.0,
            random_state=seed,
            n_jobs=-1,
            verbose=-1,
        )
    return HistGradientBoostingRegressor(
        loss="absolute_error",
        max_iter=300 if is_global else 180,
        learning_rate=0.04,
        max_leaf_nodes=31 if is_global else 15,
        min_samples_leaf=60,
        l2_regularization=1.0,
        random_state=seed,
    )


def _eval_group7_baselines(
    train: pd.DataFrame,
    val: pd.DataFrame,
    test: pd.DataFrame,
) -> dict[str, Any]:
    """Reproduce original Group 7 Colab baselines exactly on the same split."""
    y_train = train["closing_price"].to_numpy()
    y_val = val["closing_price"].to_numpy()
    y_test = test["closing_price"].to_numpy()

    lin_prep = _make_base_preprocessor(scale_prices=True)
    x_tr_l = lin_prep.fit_transform(train[BASE_FEATURES])
    x_va_l = lin_prep.transform(val[BASE_FEATURES])
    x_te_l = lin_prep.transform(test[BASE_FEATURES])
    linear = LinearRegression().fit(x_tr_l, y_train)
    val_lin = np.maximum(linear.predict(x_va_l), 0.0)
    test_lin = np.maximum(linear.predict(x_te_l), 0.0)

    tree_prep = _make_base_preprocessor(scale_prices=False)
    x_tr_t = tree_prep.fit_transform(train[BASE_FEATURES])
    x_va_t = tree_prep.transform(val[BASE_FEATURES])
    x_te_t = tree_prep.transform(test[BASE_FEATURES])
    best_tree = None
    best_tree_val_mae = np.inf
    for depth, leaf in TREE_OPTIONS:
        cand = DecisionTreeRegressor(random_state=42, max_depth=depth, min_samples_leaf=leaf)
        cand.fit(x_tr_t, y_train)
        mae = mean_absolute_error(y_val, np.maximum(cand.predict(x_va_t), 0.0))
        if mae < best_tree_val_mae:
            best_tree = cand
            best_tree_val_mae = mae
    test_tree = np.maximum(best_tree.predict(x_te_t), 0.0)

    val_scores = {
        "Latest price": mean_absolute_error(y_val, val["price_lag_1"].to_numpy()),
        "Linear regression": mean_absolute_error(y_val, val_lin),
        "Decision tree": best_tree_val_mae,
    }
    selected_name = min(val_scores, key=val_scores.get)
    preds_map = {
        "Latest price": test["price_lag_1"].to_numpy(),
        "Linear regression": test_lin,
        "Decision tree": test_tree,
    }
    return {
        "latest_mae": float(mean_absolute_error(y_test, test["price_lag_1"].to_numpy())),
        "linear_mae": float(mean_absolute_error(y_test, test_lin)),
        "tree_mae": float(mean_absolute_error(y_test, test_tree)),
        "selected_mae": float(mean_absolute_error(y_test, preds_map[selected_name])),
        "selected_name": selected_name,
        "test_linear_pred": test_lin,
    }


def _select_blend(
    val_preds: dict[str, np.ndarray],
    val_lag1: np.ndarray,
    val_y_price: np.ndarray,
) -> tuple[str, dict[str, float], float, float]:
    """Choose best single model or 2-model convex blend + shrinkage on validation MAE."""
    names = list(val_preds.keys())
    best_mae = float(mean_absolute_error(val_y_price, val_lag1))
    best_label = "Latest price"
    best_weights: dict[str, float] = {}
    best_alpha = 0.0

    # Single models with shrinkage
    for name in names:
        r_pred = val_preds[name]
        for alpha in SHRINK_GRID[1:]:
            price_pred = reconstruct_price(val_lag1, alpha * r_pred)
            mae = float(mean_absolute_error(val_y_price, price_pred))
            if mae < best_mae - 1e-6:
                best_mae = mae
                best_label = name if alpha == 1.0 else f"{name} (shrunk {int(alpha * 100)}%)"
                best_weights = {name: 1.0}
                best_alpha = alpha

    # Pairwise equal/weighted blends + all-model average with shrinkage
    candidates: list[tuple[str, dict[str, float]]] = []
    for i, n1 in enumerate(names):
        for n2 in names[i + 1 :]:
            candidates.append((f"Ensemble ({n1} + {n2})", {n1: 0.5, n2: 0.5}))
            candidates.append((f"Ensemble (70% {n1} + 30% {n2})", {n1: 0.7, n2: 0.3}))
            candidates.append((f"Ensemble (30% {n1} + 70% {n2})", {n1: 0.3, n2: 0.7}))
    eq_w = 1.0 / len(names)
    candidates.append(("Ensemble (All)", {n: eq_w for n in names}))

    for label, weights in candidates:
        blended = sum(w * val_preds[n] for n, w in weights.items())
        for alpha in SHRINK_GRID[1:]:
            price_pred = reconstruct_price(val_lag1, alpha * blended)
            mae = float(mean_absolute_error(val_y_price, price_pred))
            if mae < best_mae - 1e-6:
                best_mae = mae
                best_label = label if alpha == 1.0 else f"{label} ({int(alpha * 100)}%)"
                best_weights = weights
                best_alpha = alpha

    return best_label, best_weights, best_alpha, best_mae


def _fit_global_lgbm(
    panels: dict[str, tuple[pd.DataFrame, pd.DataFrame]],
    tickers: list[str],
    train_end: pd.Period,
    val_end: pd.Period,
    *,
    full_history: bool = False,
) -> tuple[Any, dict[str, int], dict[str, int]]:
    """Fit a single multi-commodity L1 LightGBM across all 32 commodities."""
    ticker_to_id = {t: i for i, t in enumerate(tickers)}
    frames = []
    geo_codes: set[str] = set()
    for t in tickers:
        hist = panels[t][0]
        if full_history:
            part = hist
        else:
            part = hist.loc[hist["month"].le(train_end)]
        frames.append(part)
        geo_codes.update(part["geo_id"].unique().tolist())

    geo_to_id = {g: i for i, g in enumerate(sorted(geo_codes))}
    train_df = pd.concat(frames, ignore_index=True)
    x = train_df[NUMERIC_ENGINEERED_FEATURES].copy()
    x["commodity_id"] = train_df["commodity"].map(ticker_to_id).astype(int)
    x["geo_code"] = train_df["geo_id"].map(geo_to_id).fillna(-1).astype(int)
    x["calendar_month"] = train_df["calendar_month"].astype(int)
    y = train_df["log_ret_target"].to_numpy()

    model = _make_l1_booster(seed=42, is_global=True)
    model.fit(x, y)
    return model, ticker_to_id, geo_to_id


def _global_predict(
    model: Any,
    frame: pd.DataFrame,
    ticker: str,
    ticker_to_id: dict[str, int],
    geo_to_id: dict[str, int],
) -> np.ndarray:
    x = frame[NUMERIC_ENGINEERED_FEATURES].copy()
    x["commodity_id"] = ticker_to_id[ticker]
    x["geo_code"] = frame["geo_id"].map(geo_to_id).fillna(-1).astype(int)
    x["calendar_month"] = frame["calendar_month"].astype(int)
    return np.asarray(model.predict(x), dtype=float)


def _format_month_label(period: pd.Period) -> str:
    return period.strftime("%B %Y")


def _safe_round(val: float, digits: int = 2) -> float:
    if not np.isfinite(val):
        return 0.0
    return round(float(val), digits)


def main() -> None:
    print(f"Loading World Bank PHL RTFP release {RELEASE}...")
    market, food, market_labels, bulacan_id = load_world_bank_data()
    tickers = list(food.index)
    latest_month = market["month"].max()
    panels, forecast_month = build_all_panels(market, food)
    train_end, val_end, all_months = get_split_cutoffs(panels)
    print(
        f"Data ready: {len(market_labels)} markets, {len(tickers)} commodities, "
        f"split train<={train_end}, val<={val_end}, test={val_end + 1}..{all_months[-1]}, "
        f"forecast={forecast_month}, LGBM={'yes' if HAS_LGBM else 'no (HistGBR fallback)'}"
    )

    print("Training global multi-commodity L1 model (train split)...")
    global_model, t2id, g2id = _fit_global_lgbm(panels, tickers, train_end, val_end, full_history=False)

    metrics_rows: list[dict[str, Any]] = []
    forecasts_out: dict[str, dict[str, dict[str, Any]]] = {gid: {} for gid in market_labels.index}
    bulacan_rice_trace: list[dict[str, Any]] = []
    total_held_out_rows = 0
    colab_wins_lin = 0
    colab_wins_tree = 0
    colab_wins_sel = 0
    upgraded_wins = 0
    ensemble_wins = 0

    # Store per-commodity winning blend spec for full-history refit
    chosen_specs: dict[str, tuple[str, dict[str, float], float, float, float]] = {}

    for ticker in tickers:
        hist, future = panels[ticker]
        train, val, test = split_by_date(hist, train_end, val_end)
        if train.empty or val.empty or test.empty:
            raise ValueError(f"Insufficient split rows for {ticker}")

        total_held_out_rows += len(test)
        base_res = _eval_group7_baselines(train, val, test)
        if base_res["linear_mae"] < base_res["latest_mae"]:
            colab_wins_lin += 1
        if base_res["tree_mae"] < base_res["latest_mae"]:
            colab_wins_tree += 1
        if base_res["selected_mae"] < base_res["latest_mae"]:
            colab_wins_sel += 1

        # Prepare upgraded engineered features
        lin_prep = _make_linear_return_preprocessor()
        x_tr_lin = lin_prep.fit_transform(train[NUMERIC_ENGINEERED_FEATURES + BASE_CATEGORICAL])
        x_va_lin = lin_prep.transform(val[NUMERIC_ENGINEERED_FEATURES + BASE_CATEGORICAL])
        x_te_lin = lin_prep.transform(test[NUMERIC_ENGINEERED_FEATURES + BASE_CATEGORICAL])

        y_tr_ret = train["log_ret_target"].to_numpy()
        y_va_price = val["closing_price"].to_numpy()
        y_te_price = test["closing_price"].to_numpy()
        va_lag1 = val["price_lag_1"].to_numpy()
        te_lag1 = test["price_lag_1"].to_numpy()

        # Model 1: Huber (robust L1/L2) on log-returns
        huber = HuberRegressor(alpha=1.0, max_iter=500, epsilon=1.35)
        huber.fit(x_tr_lin, y_tr_ret)
        va_huber = np.asarray(huber.predict(x_va_lin), dtype=float)
        te_huber = np.asarray(huber.predict(x_te_lin), dtype=float)

        # Model 2: Ridge (tuned on val MAE) on log-returns
        best_ridge_alpha = 50.0
        best_ridge_mae = np.inf
        best_ridge = None
        for r_alpha in (1.0, 10.0, 50.0, 200.0):
            r_model = Ridge(alpha=r_alpha, random_state=42)
            r_model.fit(x_tr_lin, y_tr_ret)
            r_pred = np.asarray(r_model.predict(x_va_lin), dtype=float)
            r_mae = float(mean_absolute_error(y_va_price, reconstruct_price(va_lag1, r_pred)))
            if r_mae < best_ridge_mae:
                best_ridge_mae = r_mae
                best_ridge_alpha = r_alpha
                best_ridge = r_model
        va_ridge = np.asarray(best_ridge.predict(x_va_lin), dtype=float)
        te_ridge = np.asarray(best_ridge.predict(x_te_lin), dtype=float)

        # Model 3: Local LightGBM (L1) on log-returns
        x_tr_gb = train[NUMERIC_ENGINEERED_FEATURES + ["calendar_month"]]
        x_va_gb = val[NUMERIC_ENGINEERED_FEATURES + ["calendar_month"]]
        x_te_gb = test[NUMERIC_ENGINEERED_FEATURES + ["calendar_month"]]
        local_gb = _make_l1_booster(seed=42, is_global=False)
        local_gb.fit(x_tr_gb, y_tr_ret)
        va_lgb = np.asarray(local_gb.predict(x_va_gb), dtype=float)
        te_lgb = np.asarray(local_gb.predict(x_te_gb), dtype=float)

        # Model 4: Global Multi-Commodity LightGBM (L1)
        va_glb = _global_predict(global_model, val, ticker, t2id, g2id)
        te_glb = _global_predict(global_model, test, ticker, t2id, g2id)

        val_map = {"Huber": va_huber, "Ridge": va_ridge, "LightGBM": va_lgb, "GlobalLGBM": va_glb}
        test_map = {"Huber": te_huber, "Ridge": te_ridge, "LightGBM": te_lgb, "GlobalLGBM": te_glb}

        chosen_label, weights, shrink_alpha, _ = _select_blend(val_map, va_lag1, y_va_price)

        if shrink_alpha == 0.0 or not weights:
            val_ret_blend = np.zeros_like(va_lag1, dtype=float)
            test_ret_blend = np.zeros_like(te_lag1, dtype=float)
        else:
            val_ret_blend = shrink_alpha * sum(w * val_map[n] for n, w in weights.items())
            test_ret_blend = shrink_alpha * sum(w * test_map[n] for n, w in weights.items())

        # Conformal interval half-width in log-return space (90th percentile of val residuals)
        val_true_ret = val["log_ret_target"].to_numpy()
        val_abs_resid = np.abs(val_true_ret - val_ret_blend)
        q90_log = float(np.nanquantile(val_abs_resid, 0.90))
        q90_log = float(np.clip(q90_log, 0.01, 0.45))

        test_pred_price = reconstruct_price(te_lag1, test_ret_blend)
        upgraded_mae = float(mean_absolute_error(y_te_price, test_pred_price))
        upgraded_mape = float(np.mean(np.abs(y_te_price - test_pred_price) / np.maximum(y_te_price, 1e-6)) * 100.0)
        latest_mae = base_res["latest_mae"]
        imp_pct = (latest_mae - upgraded_mae) / max(latest_mae, 1e-9) * 100.0
        beats_baseline = upgraded_mae < latest_mae

        if beats_baseline:
            upgraded_wins += 1
        if "Ensemble" in chosen_label:
            ensemble_wins += 1

        chosen_specs[ticker] = (chosen_label, weights, shrink_alpha, best_ridge_alpha, q90_log)

        metrics_rows.append(
            {
                "ticker": ticker,
                "name": str(food.at[ticker, "Commodity"]),
                "unit": str(food.at[ticker, "Unit"]),
                "latest_price_mae": _safe_round(latest_mae, 4),
                "colab_linear_mae": _safe_round(base_res["linear_mae"], 4),
                "colab_tree_mae": _safe_round(base_res["tree_mae"], 4),
                "upgraded_mae": _safe_round(upgraded_mae, 4),
                "upgraded_mape": _safe_round(upgraded_mape, 2),
                "upgraded_method": chosen_label,
                "mae_improvement_pct": _safe_round(imp_pct, 2),
                "beats_baseline": bool(beats_baseline),
            }
        )

        if ticker == "rice":
            b_mask = test["geo_id"].eq(bulacan_id).to_numpy()
            b_df = test.loc[b_mask].copy()
            b_df["colab_linear"] = base_res["test_linear_pred"][b_mask]
            b_df["upgraded"] = test_pred_price[b_mask]
            b_df = b_df.sort_values("month")
            for row in b_df.itertuples(index=False):
                bulacan_rice_trace.append(
                    {
                        "month": str(row.month),
                        "actual": _safe_round(row.closing_price, 2),
                        "baseline": _safe_round(row.price_lag_1, 2),
                        "colab_linear": _safe_round(row.colab_linear, 2),
                        "upgraded": _safe_round(row.upgraded, 2),
                    }
                )

        print(
            f"  {ticker:20s} | Base {latest_mae:6.3f} | ColabLin {base_res['linear_mae']:6.3f} "
            f"| Upgr {upgraded_mae:6.3f} ({imp_pct:+5.1f}%) | {chosen_label}"
        )

    # Full-history refit for next-month forecasts
    print("\nRefitting global model on full history for next-month forecasts...")
    full_global_model, full_t2id, full_g2id = _fit_global_lgbm(
        panels, tickers, train_end, val_end, full_history=True
    )

    for ticker in tickers:
        hist, future = panels[ticker]
        chosen_label, weights, shrink_alpha, ridge_alpha, q90_log = chosen_specs[ticker]
        if future.empty:
            continue

        f_lag1 = future["price_lag_1"].to_numpy()
        if shrink_alpha == 0.0 or not weights:
            pred_ret = np.zeros(len(future), dtype=float)
        else:
            preds_full: dict[str, np.ndarray] = {}
            if "Huber" in weights or "Ridge" in weights:
                lin_prep_f = _make_linear_return_preprocessor()
                x_full_lin = lin_prep_f.fit_transform(hist[NUMERIC_ENGINEERED_FEATURES + BASE_CATEGORICAL])
                x_fut_lin = lin_prep_f.transform(future[NUMERIC_ENGINEERED_FEATURES + BASE_CATEGORICAL])
                y_full_ret = hist["log_ret_target"].to_numpy()
                if "Huber" in weights:
                    h_full = HuberRegressor(alpha=1.0, max_iter=500, epsilon=1.35).fit(x_full_lin, y_full_ret)
                    preds_full["Huber"] = np.asarray(h_full.predict(x_fut_lin), dtype=float)
                if "Ridge" in weights:
                    r_full = Ridge(alpha=ridge_alpha, random_state=42).fit(x_full_lin, y_full_ret)
                    preds_full["Ridge"] = np.asarray(r_full.predict(x_fut_lin), dtype=float)
            if "LightGBM" in weights:
                gb_full = _make_l1_booster(seed=42, is_global=False)
                gb_full.fit(hist[NUMERIC_ENGINEERED_FEATURES + ["calendar_month"]], hist["log_ret_target"].to_numpy())
                preds_full["LightGBM"] = np.asarray(
                    gb_full.predict(future[NUMERIC_ENGINEERED_FEATURES + ["calendar_month"]]), dtype=float
                )
            if "GlobalLGBM" in weights:
                preds_full["GlobalLGBM"] = _global_predict(full_global_model, future, ticker, full_t2id, full_g2id)

            pred_ret = shrink_alpha * sum(w * preds_full[n] for n, w in weights.items())

        f_price = reconstruct_price(f_lag1, pred_ret)
        f_low = reconstruct_price(f_lag1, pred_ret - q90_log)
        f_high = reconstruct_price(f_lag1, pred_ret + q90_log)

        for idx, gid in enumerate(future["geo_id"].tolist()):
            latest_p = _safe_round(f_lag1[idx], 2)
            fore_p = _safe_round(f_price[idx], 2)
            low_p = _safe_round(min(f_low[idx], fore_p), 2)
            high_p = _safe_round(max(f_high[idx], fore_p), 2)
            low_p = max(0.0, low_p)
            delta = _safe_round(fore_p - latest_p, 2)
            pct = _safe_round((delta / latest_p * 100.0) if latest_p > 0 else 0.0, 2)
            forecasts_out[gid][ticker] = {
                "latest": latest_p,
                "forecast": fore_p,
                "low": low_p,
                "high": high_p,
                "delta": delta,
                "pct_change": pct,
                "method": chosen_label,
            }

    # Drop any market with no forecasts (should still be 109)
    market_static = (
        market.drop_duplicates("geo_id")[["geo_id", "mkt_name", "adm1_name", "lat", "lon"]]
        .sort_values("mkt_name")
    )
    markets_out = [
        {
            "geo_id": str(row.geo_id),
            "name": str(row.mkt_name),
            "region": str(row.adm1_name) if pd.notna(row.adm1_name) else "Philippines",
            "lat": _safe_round(float(row.lat), 4),
            "lon": _safe_round(float(row.lon), 4),
        }
        for row in market_static.itertuples(index=False)
    ]

    commodities_out = [
        commodity_metadata(str(ticker), str(row.Commodity), str(row.Unit))
        for ticker, row in food.iterrows()
    ]

    # Last 24 months history for sparklines/modal chart
    hist_months = sorted(market["month"].unique())[-24:]
    hist_month_strs = [str(m) for m in hist_months]
    hist_slice = market.loc[market["month"].isin(hist_months)].copy()
    history_series: dict[str, dict[str, list[float | None]]] = {}
    for gid in market_static["geo_id"].tolist():
        gdf = hist_slice.loc[hist_slice["geo_id"].eq(gid)].set_index("month")
        t_map: dict[str, list[float | None]] = {}
        for ticker in tickers:
            col = f"c_{ticker}"
            vals: list[float | None] = []
            for m in hist_months:
                if m in gdf.index and pd.notna(gdf.at[m, col]):
                    v = gdf.at[m, col]
                    if isinstance(v, pd.Series):
                        v = v.iloc[0]
                    vals.append(_safe_round(float(v), 2))
                else:
                    vals.append(None)
            t_map[ticker] = vals
        history_series[str(gid)] = t_map

    improvements = [r["mae_improvement_pct"] for r in metrics_rows]
    metrics_out = {
        "split": {
            "train": f"{all_months[0]} to {train_end}",
            "validation": f"{train_end + 1} to {val_end}",
            "test": f"{val_end + 1} to {all_months[-1]}",
        },
        "summary": {
            "total_commodities": len(tickers),
            "held_out_rows": int(total_held_out_rows),
            "colab_baseline_wins": {
                "linear_regression": int(colab_wins_lin),
                "decision_tree": int(colab_wins_tree),
                "selected_on_val": int(colab_wins_sel),
            },
            "upgraded_wins": {
                "selected_model": int(upgraded_wins),
                "ensemble": int(ensemble_wins),
            },
            "avg_mae_reduction_pct": _safe_round(float(np.mean(improvements)), 2),
            "median_mae_reduction_pct": _safe_round(float(np.median(improvements)), 2),
        },
        "commodities": sorted(metrics_rows, key=lambda r: r["mae_improvement_pct"], reverse=True),
        "bulacan_rice_trace": bulacan_rice_trace,
    }

    manifest_out = {
        "release": RELEASE,
        "forecast_month": str(forecast_month),
        "forecast_label": _format_month_label(forecast_month),
        "latest_month": str(latest_month),
        "latest_label": _format_month_label(latest_month),
        "currency": "PHP",
        "market_count": len(markets_out),
        "commodity_count": len(commodities_out),
        "default_market_id": str(bulacan_id),
        "model_pipeline": (
            "Log-Return L1 Shrinkage Ensemble (Huber + Ridge + LightGBM + Global LightGBM)"
            if HAS_LGBM
            else "Log-Return L1 Shrinkage Ensemble (Huber + Ridge + HistGBR + Global HistGBR)"
        ),
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    files = {
        "manifest.json": manifest_out,
        "markets.json": markets_out,
        "commodities.json": commodities_out,
        "forecasts.json": forecasts_out,
        "history.json": {"months": hist_month_strs, "series": history_series},
        "metrics.json": metrics_out,
    }
    total_bytes = 0
    for name, payload in files.items():
        path = OUT_DIR / name
        content = json.dumps(payload, separators=(",", ":"), allow_nan=False)
        path.write_text(content, encoding="utf-8")
        size = len(content.encode("utf-8"))
        total_bytes += size
        print(f"Wrote {path.name:18s} ({size / 1024:7.1f} KB)")

    print(
        f"\nTOTAL artifacts size: {total_bytes / (1024 * 1024):.2f} MB\n"
        f"Colab baseline wins (vs Latest price): Linear={colab_wins_lin}/32, Tree={colab_wins_tree}/32, Val-Selected={colab_wins_sel}/32\n"
        f"Upgraded pipeline wins (vs Latest price): {upgraded_wins}/32 (Ensembles: {ensemble_wins}), "
        f"Avg MAE reduction: {metrics_out['summary']['avg_mae_reduction_pct']:+.2f}%, "
        f"Median: {metrics_out['summary']['median_mae_reduction_pct']:+.2f}%"
    )


if __name__ == "__main__":
    main()
