"""Train log-return Linear Regression & Decision Tree models and emit JSON artifacts."""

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
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression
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
    RELEASE,
    build_all_panels,
    commodity_metadata,
    get_split_cutoffs,
    load_world_bank_data,
    reconstruct_price,
    split_by_date,
)

OUT_DIR = Path(__file__).resolve().parent.parent / "api" / "data"
BASE_TREE_OPTIONS = list(product([4, 8, 12], [20, 60, 120]))

# Clean, leakage-free engineered feature sets (strictly <= t-1)
MINIMAL_FEATURES = ["ret_1", "nat_ret_1", "gap_vs_nat", "sin_m1", "cos_m1"]
COMPACT_FEATURES = [
    "ret_1",
    "log_ratio_ma3",
    "log_ratio_ma6",
    "sin_m1",
    "cos_m1",
    "nat_ret_1",
    "reg_ret_1",
    "gap_vs_nat",
    "gap_vs_reg",
]
FULL_FEATURES = [
    "ret_1",
    "ret_2",
    "ret_3",
    "ret_6",
    "ret_12",
    "ret_accel",
    "log_ratio_ma3",
    "log_ratio_ma6",
    "log_ratio_ma12",
    "vol_3",
    "vol_6",
    "sin_m1",
    "cos_m1",
    "sin_m2",
    "cos_m2",
    "nat_ret_1",
    "nat_ret_3",
    "reg_ret_1",
    "gap_vs_nat",
    "gap_vs_reg",
    "basket_nat_ret_1",
    "basket_mkt_ret_1",
    "has_source_lag_1",
]
LR_FEATURE_SETS = [
    ("minimal", MINIMAL_FEATURES),
    ("compact", COMPACT_FEATURES),
    ("full", FULL_FEATURES),
]
DT_DEPTHS = (2, 3, 4, 5)
DT_LEAVES = (100, 200, 400)


def _make_base_preprocessor(*, scale_prices: bool) -> ColumnTransformer:
    price_tf = StandardScaler() if scale_prices else "passthrough"
    return ColumnTransformer(
        [
            ("categories", OneHotEncoder(handle_unknown="ignore", drop="first"), BASE_CATEGORICAL),
            ("prices", price_tf, BASE_LAGS),
        ]
    )


def _eval_group7_baselines(
    train: pd.DataFrame,
    val: pd.DataFrame,
    test: pd.DataFrame,
) -> dict[str, Any]:
    """Reproduce original Group 7 Colab raw-price baselines on the exact same split."""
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
    for depth, leaf in BASE_TREE_OPTIONS:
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
        f"forecast={forecast_month} | Models: Linear Regression & Decision Tree"
    )

    metrics_rows: list[dict[str, Any]] = []
    forecasts_out: dict[str, dict[str, dict[str, Any]]] = {gid: {} for gid in market_labels.index}
    bulacan_rice_trace: list[dict[str, Any]] = []
    rice_trace_months: list[str] = []
    rice_traces: dict[str, dict[str, list[float | None]]] = {}
    total_held_out_rows = 0
    colab_wins_lin = 0
    colab_wins_tree = 0
    colab_wins_sel = 0
    upgraded_wins = 0
    lr_chosen_count = 0
    dt_chosen_count = 0

    chosen_specs: dict[str, dict[str, Any]] = {}

    for ticker in tickers:
        hist, _ = panels[ticker]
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

        y_tr_ret = np.clip(train["log_ret_target"].to_numpy(), -0.25, 0.25)
        y_va_price = val["closing_price"].to_numpy()
        y_te_price = test["closing_price"].to_numpy()
        va_lag1 = val["price_lag_1"].to_numpy()
        te_lag1 = test["price_lag_1"].to_numpy()

        # Model 1: Linear Regression on log-returns (feature set tuned on validation MAE)
        best_lr_val_mae = np.inf
        best_lr_feats = COMPACT_FEATURES
        best_lr_va_ret = np.zeros_like(va_lag1, dtype=float)
        best_lr_te_ret = np.zeros_like(te_lag1, dtype=float)
        for _, fset in LR_FEATURE_SETS:
            lr_pipe = Pipeline(
                [
                    ("imputer", SimpleImputer(strategy="median")),
                    ("scaler", StandardScaler()),
                    ("lr", LinearRegression()),
                ]
            )
            lr_pipe.fit(train[fset], y_tr_ret)
            va_ret = np.asarray(lr_pipe.predict(val[fset]), dtype=float)
            va_mae = float(mean_absolute_error(y_va_price, reconstruct_price(va_lag1, va_ret)))
            if va_mae < best_lr_val_mae:
                best_lr_val_mae = va_mae
                best_lr_feats = fset
                best_lr_va_ret = va_ret
                best_lr_te_ret = np.asarray(lr_pipe.predict(test[fset]), dtype=float)

        # Model 2: Shallow pruned Decision Tree on log-returns (tuned on validation MAE)
        dt_imp = SimpleImputer(strategy="median")
        x_tr_dt = dt_imp.fit_transform(train[COMPACT_FEATURES])
        x_va_dt = dt_imp.transform(val[COMPACT_FEATURES])
        x_te_dt = dt_imp.transform(test[COMPACT_FEATURES])

        best_dt_val_mae = np.inf
        best_dt_depth = 3
        best_dt_leaf = 200
        best_dt_va_ret = np.zeros_like(va_lag1, dtype=float)
        best_dt_te_ret = np.zeros_like(te_lag1, dtype=float)
        for depth in DT_DEPTHS:
            for leaf in DT_LEAVES:
                dt = DecisionTreeRegressor(
                    max_depth=depth,
                    min_samples_leaf=leaf,
                    random_state=42,
                ).fit(x_tr_dt, y_tr_ret)
                va_ret = np.asarray(dt.predict(x_va_dt), dtype=float)
                va_mae = float(mean_absolute_error(y_va_price, reconstruct_price(va_lag1, va_ret)))
                if va_mae < best_dt_val_mae:
                    best_dt_val_mae = va_mae
                    best_dt_depth = depth
                    best_dt_leaf = leaf
                    best_dt_va_ret = va_ret
                    best_dt_te_ret = np.asarray(dt.predict(x_te_dt), dtype=float)

        # Pick strictly between Linear Regression and Decision Tree on validation MAE
        if best_lr_val_mae <= best_dt_val_mae:
            chosen_method = "Linear Regression"
            val_ret_pred = best_lr_va_ret
            test_ret_pred = best_lr_te_ret
            lr_chosen_count += 1
        else:
            chosen_method = "Decision Tree"
            val_ret_pred = best_dt_va_ret
            test_ret_pred = best_dt_te_ret
            dt_chosen_count += 1

        val_true_ret = val["log_ret_target"].to_numpy()
        q90_log = float(np.clip(np.nanquantile(np.abs(val_true_ret - val_ret_pred), 0.90), 0.01, 0.45))

        test_pred_price = reconstruct_price(te_lag1, test_ret_pred)
        upgraded_mae = float(mean_absolute_error(y_te_price, test_pred_price))
        upgraded_mape = float(
            np.mean(np.abs(y_te_price - test_pred_price) / np.maximum(y_te_price, 1e-6)) * 100.0
        )
        latest_mae = base_res["latest_mae"]
        imp_pct = (latest_mae - upgraded_mae) / max(latest_mae, 1e-9) * 100.0
        beats_baseline = upgraded_mae < latest_mae
        if beats_baseline:
            upgraded_wins += 1

        chosen_specs[ticker] = {
            "method": chosen_method,
            "lr_feats": best_lr_feats,
            "dt_depth": best_dt_depth,
            "dt_leaf": best_dt_leaf,
            "q90_log": q90_log,
        }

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
                "upgraded_method": chosen_method,
                "mae_improvement_pct": _safe_round(imp_pct, 2),
                "beats_baseline": bool(beats_baseline),
            }
        )

        if ticker == "rice":
            all_rice = test.copy()
            all_rice["colab_linear"] = base_res["test_linear_pred"]
            all_rice["upgraded"] = test_pred_price
            rice_trace_months = sorted({str(m) for m in all_rice["month"].unique()})

            for gid, gdf in all_rice.groupby("geo_id", observed=True):
                g_sorted = gdf.sort_values("month")
                g_by_m = {str(r.month): r for r in g_sorted.itertuples(index=False)}
                rice_traces[str(gid)] = {
                    "actual": [
                        _safe_round(g_by_m[m].closing_price, 2) if m in g_by_m else None
                        for m in rice_trace_months
                    ],
                    "baseline": [
                        _safe_round(g_by_m[m].price_lag_1, 2) if m in g_by_m else None
                        for m in rice_trace_months
                    ],
                    "upgraded": [
                        _safe_round(g_by_m[m].upgraded, 2) if m in g_by_m else None
                        for m in rice_trace_months
                    ],
                }

            b_df = all_rice.loc[all_rice["geo_id"].eq(bulacan_id)].sort_values("month")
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
            f"  {ticker:20s} | Base {latest_mae:6.3f} | Sel {upgraded_mae:6.3f} "
            f"({imp_pct:+5.1f}%) | Acc {100.0 - upgraded_mape:5.2f}% | {chosen_method}"
        )

    # Full-history refit for next-month forecasts & exportable LR/DT models
    print("\nRefitting winning Linear Regression / Decision Tree models on full history...")
    models_out: dict[str, dict[str, Any]] = {}
    for ticker in tickers:
        hist, future = panels[ticker]
        if future.empty:
            continue
        spec = chosen_specs[ticker]
        y_full_ret = np.clip(hist["log_ret_target"].to_numpy(), -0.25, 0.25)
        f_lag1 = future["price_lag_1"].to_numpy()
        q90_log = spec["q90_log"]

        if spec["method"] == "Linear Regression":
            fset = spec["lr_feats"]
            lr_full = Pipeline(
                [
                    ("imputer", SimpleImputer(strategy="median")),
                    ("scaler", StandardScaler()),
                    ("lr", LinearRegression()),
                ]
            ).fit(hist[fset], y_full_ret)
            pred_ret = np.asarray(lr_full.predict(future[fset]), dtype=float)
            imp_step = lr_full.named_steps["imputer"]
            sc_step = lr_full.named_steps["scaler"]
            lr_step = lr_full.named_steps["lr"]
            models_out[ticker] = {
                "method": "Linear Regression",
                "features": list(fset),
                "medians": [_safe_round(float(v), 6) for v in imp_step.statistics_],
                "means": [_safe_round(float(v), 6) for v in sc_step.mean_],
                "scales": [_safe_round(float(v), 6) for v in sc_step.scale_],
                "coefs": [_safe_round(float(v), 8) for v in lr_step.coef_],
                "intercept": _safe_round(float(lr_step.intercept_), 8),
                "q90_log": _safe_round(float(q90_log), 6),
            }
        else:
            dt_imp_f = SimpleImputer(strategy="median")
            x_full = dt_imp_f.fit_transform(hist[COMPACT_FEATURES])
            x_fut = dt_imp_f.transform(future[COMPACT_FEATURES])
            dt_full = DecisionTreeRegressor(
                max_depth=spec["dt_depth"],
                min_samples_leaf=spec["dt_leaf"],
                random_state=42,
            ).fit(x_full, y_full_ret)
            pred_ret = np.asarray(dt_full.predict(x_fut), dtype=float)
            tree = dt_full.tree_
            models_out[ticker] = {
                "method": "Decision Tree",
                "features": list(COMPACT_FEATURES),
                "medians": [_safe_round(float(v), 6) for v in dt_imp_f.statistics_],
                "feature": [int(v) for v in tree.feature],
                "threshold": [_safe_round(float(v), 6) for v in tree.threshold],
                "children_left": [int(v) for v in tree.children_left],
                "children_right": [int(v) for v in tree.children_right],
                "value": [_safe_round(float(v[0][0]), 8) for v in tree.value],
                "q90_log": _safe_round(float(q90_log), 6),
            }

        f_price = reconstruct_price(f_lag1, pred_ret)
        f_low = reconstruct_price(f_lag1, pred_ret - q90_log)
        f_high = reconstruct_price(f_lag1, pred_ret + q90_log)

        for idx, gid in enumerate(future["geo_id"].tolist()):
            latest_p = _safe_round(f_lag1[idx], 2)
            fore_p = _safe_round(f_price[idx], 2)
            low_p = max(0.0, _safe_round(min(f_low[idx], fore_p), 2))
            high_p = _safe_round(max(f_high[idx], fore_p), 2)
            delta = _safe_round(fore_p - latest_p, 2)
            pct = _safe_round((delta / latest_p * 100.0) if latest_p > 0 else 0.0, 2)
            forecasts_out[gid][ticker] = {
                "latest": latest_p,
                "forecast": fore_p,
                "low": low_p,
                "high": high_p,
                "delta": delta,
                "pct_change": pct,
                "method": spec["method"],
            }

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
    mapes = [r["upgraded_mape"] for r in metrics_rows]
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
                "ensemble": 0,
            },
            "avg_mae_reduction_pct": _safe_round(float(np.mean(improvements)), 2),
            "median_mae_reduction_pct": _safe_round(float(np.median(improvements)), 2),
        },
        "commodities": sorted(metrics_rows, key=lambda r: r["mae_improvement_pct"], reverse=True),
        "bulacan_rice_trace": bulacan_rice_trace,
        "rice_trace_months": rice_trace_months,
        "rice_traces": rice_traces,
    }

    manifest_out = {
        "release": RELEASE,
        "forecast_month": str(forecast_month),
        "forecast_label": _format_month_label(forecast_month),
        "t2_month": str(forecast_month + 1),
        "t2_label": _format_month_label(forecast_month + 1),
        "latest_month": str(latest_month),
        "latest_label": _format_month_label(latest_month),
        "currency": "PHP",
        "market_count": len(markets_out),
        "commodity_count": len(commodities_out),
        "default_market_id": str(bulacan_id),
        "model_pipeline": "Log-Return Linear Regression & Decision Tree (scikit-learn)",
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
        "models.json": models_out,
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
        f"Selected models: Linear Regression={lr_chosen_count}/32, Decision Tree={dt_chosen_count}/32\n"
        f"Wins vs Latest-price baseline: {upgraded_wins}/32 (raw baseline: Linear={colab_wins_lin}/32, Tree={colab_wins_tree}/32, Val-Sel={colab_wins_sel}/32)\n"
        f"Overall Accuracy (100 - avg MAPE): {100.0 - float(np.mean(mapes)):.2f}% | "
        f"Avg MAE reduction: {metrics_out['summary']['avg_mae_reduction_pct']:+.2f}%, "
        f"Median: {metrics_out['summary']['median_mae_reduction_pct']:+.2f}%"
    )


if __name__ == "__main__":
    main()
