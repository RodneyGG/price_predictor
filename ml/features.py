"""Shared World Bank loader and leakage-free feature engineering."""

from __future__ import annotations

from pathlib import Path
from shutil import copyfileobj
from urllib.request import Request, urlopen
from zipfile import ZipFile

import numpy as np
import pandas as pd

RELEASE = "2026-11-18"
API = "https://microdata.worldbank.org/api/downloads/download/PHL_2021_RTFP_v02_M"
DATA_ARCHIVE = f"PHL_RTFP_mkt_2007_{RELEASE}.zip"
TICKER_ARCHIVE = f"PHL_RTP_ticker_info_mkt_2007_{RELEASE}.zip"
DATA_RESOURCE_ID = 361899
TICKER_RESOURCE_ID = 361901

CACHE_DIR = Path(__file__).resolve().parent / "cache"

BASE_LAGS = ["price_lag_1", "price_lag_2", "price_lag_3"]
BASE_CATEGORICAL = ["geo_id", "calendar_month"]
BASE_FEATURES = BASE_CATEGORICAL + BASE_LAGS

NUMERIC_ENGINEERED_FEATURES = [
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
    "vol_12",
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
    "lat",
    "lon",
]
ENGINEERED_FEATURES = BASE_CATEGORICAL + NUMERIC_ENGINEERED_FEATURES

# Explicit categories, default basket quantities, and suggested-budget staple weights.
_EXACT_META: dict[str, tuple[str, float, float]] = {
    "rice": ("Grains", 10.0, 0.34),
    "maize_yellow": ("Grains", 1.0, 0.0),
    "maize_white_flour": ("Grains", 1.0, 0.0),
    "eggs": ("Meat, Poultry & Eggs", 12.0, 0.14),
    "meat_chicken_whole": ("Meat, Poultry & Eggs", 1.0, 0.18),
    "meat_pork": ("Meat, Poultry & Eggs", 1.0, 0.14),
    "meat_beef": ("Meat, Poultry & Eggs", 0.5, 0.0),
    "meat_beef_chops": ("Meat, Poultry & Eggs", 0.5, 0.0),
    "fish_tilapia": ("Fish & Seafood", 1.0, 0.10),
    "fish_milkfish": ("Fish & Seafood", 1.0, 0.0),
    "fish_roundscad": ("Fish & Seafood", 1.0, 0.0),
    "anchovies": ("Fish & Seafood", 0.5, 0.0),
    "crab": ("Fish & Seafood", 0.5, 0.0),
    "shrimp": ("Fish & Seafood", 0.5, 0.0),
    "onions": ("Vegetables", 0.5, 0.04),
    "tomatoes": ("Vegetables", 0.5, 0.03),
    "garlic": ("Vegetables", 0.25, 0.03),
    "cabbage": ("Vegetables", 0.5, 0.0),
    "carrots": ("Vegetables", 0.5, 0.0),
    "eggplants": ("Vegetables", 0.5, 0.0),
    "potatoes": ("Vegetables", 0.5, 0.0),
    "squashes": ("Vegetables", 0.5, 0.0),
    "bottle_gourd": ("Vegetables", 1.0, 0.0),
    "choko": ("Vegetables", 0.5, 0.0),
    "bitter_melon": ("Vegetables", 0.5, 0.0),
    "okra": ("Vegetables", 0.5, 0.0),
    "ginger": ("Vegetables", 0.25, 0.0),
    "bananas": ("Fruits & Staples", 1.0, 0.0),
    "mangoes": ("Fruits & Staples", 1.0, 0.0),
    "calamansi": ("Fruits & Staples", 0.25, 0.0),
    "coconut": ("Fruits & Staples", 1.0, 0.0),
    "beans_mung": ("Fruits & Staples", 0.5, 0.0),
    "groundnuts": ("Fruits & Staples", 0.5, 0.0),
}


def commodity_metadata(ticker: str, full_name: str, unit: str) -> dict[str, object]:
    """Return category, default basket qty, and staple weight for a commodity."""
    if ticker in _EXACT_META:
        category, default_qty, staple_weight = _EXACT_META[ticker]
    else:
        key = f"{ticker} {full_name}".lower()
        if any(w in key for w in ("rice", "maize", "corn", "flour")):
            category, default_qty, staple_weight = "Grains", 1.0, 0.0
        elif any(w in key for w in ("meat", "beef", "pork", "chicken", "egg")):
            category, default_qty, staple_weight = "Meat, Poultry & Eggs", 1.0 if unit != "piece" else 12.0, 0.0
        elif any(w in key for w in ("fish", "anchov", "crab", "shrimp", "tilapia", "milkfish", "roundscad")):
            category, default_qty, staple_weight = "Fish & Seafood", 1.0, 0.0
        elif any(
            w in key
            for w in (
                "onion",
                "tomato",
                "garlic",
                "cabbage",
                "carrot",
                "eggplant",
                "potato",
                "squash",
                "gourd",
                "choko",
                "melon",
                "ginger",
            )
        ):
            category, default_qty, staple_weight = "Vegetables", 0.5, 0.0
        else:
            category, default_qty, staple_weight = "Fruits & Staples", 1.0, 0.0
    return {
        "ticker": ticker,
        "name": full_name,
        "unit": unit,
        "category": category,
        "default_qty": default_qty,
        "staple_weight": staple_weight,
    }


def download_release_csv(
    archive_name: str,
    resource_id: int,
    cache_dir: Path = CACHE_DIR,
    **csv_options,
) -> pd.DataFrame:
    """Download and cache a World Bank PHL RTFP zip archive, then read its single CSV."""
    cache_dir.mkdir(parents=True, exist_ok=True)
    archive = cache_dir / archive_name
    if not archive.exists():
        temporary = archive.with_suffix(".part")
        request = Request(
            f"{API}/{resource_id}?filename={archive_name}",
            headers={"User-Agent": "bantay-presyo-ml/1.0"},
        )
        try:
            with urlopen(request, timeout=120) as source, temporary.open("wb") as output:
                copyfileobj(source, output)
            with ZipFile(temporary) as zipped:
                if len(zipped.namelist()) != 1:
                    raise ValueError(f"Expected a single CSV in {archive_name}, found {zipped.namelist()}")
            temporary.replace(archive)
        finally:
            temporary.unlink(missing_ok=True)
    return pd.read_csv(archive, compression="zip", **csv_options)


def load_world_bank_data(cache_dir: Path = CACHE_DIR) -> tuple[pd.DataFrame, pd.DataFrame, pd.Series, str]:
    """Load and validate the 109-market, 32-commodity PHL RTFP dataset."""
    tickers = download_release_csv(TICKER_ARCHIVE, TICKER_RESOURCE_ID, cache_dir=cache_dir)
    food = (
        tickers.loc[tickers["food_index_weight"].astype(str).eq("1")]
        .set_index("ticker")[["full_name", "units"]]
        .rename(columns={"full_name": "Commodity", "units": "Unit"})
    )
    food["Unit"] = food["Unit"].str.lower().replace({"unit": "piece"})
    if len(food) != 32 or not food.index.is_unique:
        raise ValueError(f"Expected 32 unique food commodities, got {len(food)}.")

    closing = [f"c_{ticker}" for ticker in food.index]
    source_keys = ["geo_id", "mkt_name", "adm1_name", "lat", "lon", "price_date", "currency"]
    raw = download_release_csv(
        DATA_ARCHIVE,
        DATA_RESOURCE_ID,
        cache_dir=cache_dir,
        usecols=source_keys + list(food.index) + closing,
        parse_dates=["price_date"],
    )
    if not raw["currency"].eq("PHP").all():
        raise ValueError("Expected all prices to be in PHP.")
    if raw.duplicated(["geo_id", "price_date"]).any():
        raise ValueError("Found duplicate market-month rows.")

    market = raw.loc[raw[["lat", "lon"]].notna().all(axis=1)].copy()
    market["month"] = market["price_date"].dt.to_period("M")
    market_labels = market.drop_duplicates("geo_id").set_index("geo_id")["mkt_name"]
    if len(market_labels) != 109:
        raise ValueError(f"Expected 109 local markets, got {len(market_labels)}.")
    bulacan_id = market_labels[market_labels.eq("Bulacan")].index.item()
    return market, food, market_labels, bulacan_id


def _calendar_aligned_lags(panel: pd.DataFrame) -> pd.DataFrame:
    """Compute strictly lagged (<= t-1) single-series features with calendar-gap guards."""
    panel = panel.sort_values(["geo_id", "month"]).copy()
    panel["month_number"] = panel["month"].astype("int64")
    grouped = panel.groupby("geo_id", sort=False)

    # Calendar-aligned price lags (1..13) for exact horizon returns
    for shift in (1, 2, 3, 4, 7, 13):
        prev_price = grouped["closing_price"].shift(shift)
        gap = panel["month_number"] - grouped["month_number"].shift(shift)
        panel[f"_p_lag_{shift}"] = prev_price.where(gap.eq(shift))

    panel["price_lag_1"] = panel["_p_lag_1"]
    panel["price_lag_2"] = panel["_p_lag_2"]
    panel["price_lag_3"] = panel["_p_lag_3"]

    # Source observation availability at t-1 (calendar aligned)
    prev_src = grouped["source_price"].shift(1)
    gap_1 = panel["month_number"] - grouped["month_number"].shift(1)
    panel["has_source_lag_1"] = prev_src.where(gap_1.eq(1)).notna().astype(float)

    # Strictly lagged returns (information known at end of t-1)
    def _safe_log_ratio(num: pd.Series, den: pd.Series) -> pd.Series:
        valid = num.gt(0) & den.gt(0)
        out = pd.Series(np.nan, index=num.index, dtype=float)
        out.loc[valid] = np.log(num.loc[valid] / den.loc[valid])
        return out

    panel["ret_1"] = _safe_log_ratio(panel["_p_lag_1"], panel["_p_lag_2"])
    panel["ret_2"] = _safe_log_ratio(panel["_p_lag_2"], panel["_p_lag_3"])
    panel["ret_3"] = _safe_log_ratio(panel["_p_lag_1"], panel["_p_lag_4"])
    panel["ret_6"] = _safe_log_ratio(panel["_p_lag_1"], panel["_p_lag_7"])
    panel["ret_12"] = _safe_log_ratio(panel["_p_lag_1"], panel["_p_lag_13"])
    panel["ret_accel"] = panel["ret_1"] - panel["ret_2"]

    # Rolling mean-reversion ratios & volatility strictly from <= t-1
    p_shifted = panel["price_lag_1"]
    r_shifted = panel["ret_1"]
    for win in (3, 6, 12):
        ma = p_shifted.groupby(panel["geo_id"], sort=False).transform(
            lambda s, w=win: s.rolling(w, min_periods=max(2, w // 2)).mean()
        )
        panel[f"log_ratio_ma{win}"] = _safe_log_ratio(p_shifted, ma)
        vol = r_shifted.groupby(panel["geo_id"], sort=False).transform(
            lambda s, w=win: s.rolling(w, min_periods=max(2, w // 2)).std()
        )
        panel[f"vol_{win}"] = vol

    # Target month cyclic seasonality
    cm = panel["month"].dt.month
    panel["calendar_month"] = cm
    angle = 2.0 * np.pi * cm / 12.0
    panel["sin_m1"] = np.sin(angle)
    panel["cos_m1"] = np.cos(angle)
    panel["sin_m2"] = np.sin(2.0 * angle)
    panel["cos_m2"] = np.cos(2.0 * angle)

    # Target log-return (historical rows only; NaN for forecast_month)
    panel["log_ret_target"] = _safe_log_ratio(panel["closing_price"], panel["price_lag_1"])

    drop_tmp = [f"_p_lag_{s}" for s in (1, 2, 3, 4, 7, 13)]
    return panel.drop(columns=drop_tmp)


def build_all_panels(
    market: pd.DataFrame,
    food: pd.DataFrame,
) -> tuple[dict[str, tuple[pd.DataFrame, pd.DataFrame]], pd.Period]:
    """Build leakage-free (historical, forecast) panels for all 32 commodities."""
    forecast_month = market["month"].max() + 1
    market_static = market.drop_duplicates("geo_id")[["geo_id", "adm1_name", "lat", "lon"]]

    per_ticker: dict[str, pd.DataFrame] = {}
    basket_parts: list[pd.DataFrame] = []

    for ticker in food.index:
        sub = market[["geo_id", "month", f"c_{ticker}", ticker]].rename(
            columns={f"c_{ticker}": "closing_price", ticker: "source_price"}
        )
        future = market_static[["geo_id"]].assign(month=forecast_month)
        combined = pd.concat([sub, future], ignore_index=True)
        enriched = _calendar_aligned_lags(combined).merge(market_static, on="geo_id", how="left")
        enriched["commodity"] = ticker

        # Cross-market stats at t-1 (strictly computed from lagged columns)
        nat_med_p = enriched.groupby("month")["price_lag_1"].transform("median")
        nat_ret_1 = enriched.groupby("month")["ret_1"].transform("median")
        nat_ret_3 = enriched.groupby("month")["ret_3"].transform("median")
        reg_med_p = enriched.groupby(["adm1_name", "month"])["price_lag_1"].transform("median")
        reg_ret_1 = enriched.groupby(["adm1_name", "month"])["ret_1"].transform("median")

        enriched["nat_ret_1"] = nat_ret_1
        enriched["nat_ret_3"] = nat_ret_3
        enriched["reg_ret_1"] = reg_ret_1
        valid_nat = enriched["price_lag_1"].gt(0) & nat_med_p.gt(0)
        valid_reg = enriched["price_lag_1"].gt(0) & reg_med_p.gt(0)
        enriched["gap_vs_nat"] = np.where(valid_nat, np.log(enriched["price_lag_1"] / nat_med_p.where(valid_nat, 1.0)), np.nan)
        enriched["gap_vs_reg"] = np.where(valid_reg, np.log(enriched["price_lag_1"] / reg_med_p.where(valid_reg, 1.0)), np.nan)

        per_ticker[ticker] = enriched
        basket_parts.append(enriched[["geo_id", "month", "ret_1"]])

    # Basket-wide food inflation momentum at t-1 across all commodities
    basket_all = pd.concat(basket_parts, ignore_index=True)
    nat_basket = basket_all.groupby("month")["ret_1"].median().rename("basket_nat_ret_1")
    mkt_basket = basket_all.groupby(["geo_id", "month"])["ret_1"].median().rename("basket_mkt_ret_1")

    panels: dict[str, tuple[pd.DataFrame, pd.DataFrame]] = {}
    for ticker, df in per_ticker.items():
        df = df.merge(nat_basket, on="month", how="left").merge(mkt_basket, on=["geo_id", "month"], how="left")
        usable_base = df[BASE_LAGS].notna().all(axis=1) & df[BASE_LAGS].gt(0).all(axis=1)
        historical = df.loc[
            usable_base
            & df["closing_price"].notna()
            & df["closing_price"].gt(0)
            & df["month"].lt(forecast_month)
        ].copy()
        forecast = df.loc[usable_base & df["month"].eq(forecast_month)].copy()
        panels[ticker] = (historical, forecast)

    return panels, forecast_month


def get_split_cutoffs(panels: dict[str, tuple[pd.DataFrame, pd.DataFrame]]) -> tuple[pd.Period, pd.Period, pd.PeriodIndex]:
    """Return exact Group 7 Colab chronological 70/15/15 split cutoffs."""
    months = pd.PeriodIndex(sorted(set().union(*(set(hist["month"]) for hist, _ in panels.values()))))
    train_end = months[int(len(months) * 0.70) - 1]
    val_end = months[int(len(months) * 0.85) - 1]
    if not (train_end < val_end < months[-1]):
        raise ValueError(f"Invalid split cutoffs: {train_end}, {val_end}, {months[-1]}")
    return train_end, val_end, months


def split_by_date(
    history: pd.DataFrame,
    train_end: pd.Period,
    val_end: pd.Period,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Split a commodity history chronologically keeping only training-seen markets."""
    train = history.loc[history["month"].le(train_end)].copy()
    known_markets = train["geo_id"].unique()
    later = history.loc[history["geo_id"].isin(known_markets)]
    val = later.loc[later["month"].gt(train_end) & later["month"].le(val_end)].copy()
    test = later.loc[later["month"].gt(val_end)].copy()
    return train, val, test


def reconstruct_price(price_lag_1: np.ndarray | pd.Series, log_ret_pred: np.ndarray, clip: float = 0.5) -> np.ndarray:
    """Convert predicted monthly log-returns back to non-negative PHP prices."""
    base = np.asarray(price_lag_1, dtype=float)
    r = np.clip(np.asarray(log_ret_pred, dtype=float), -clip, clip)
    return np.maximum(base * np.exp(r), 0.0)
