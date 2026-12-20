# Bantay Presyo Design Specification

**Date:** 2026-12-20  
**Repository:** `RodneyGG/price_predictor`  
**Selected Approach:** Approach 1 — Single-Repo Vercel App (Next.js App Router + FastAPI Python Serverless) powered by a Colab Pro Artifact Bundle

## 1. Intent & Goals
- **Audience:** Everyday Philippine wet-market (*palengke*) shoppers checking next month's expected food prices and what their peso budget is worth.
- **Goals:**
  1. Improve forecasting accuracy over the original Group 7 Colab notebook on the exact same chronological split (`2007-04`–`2020-12` train, `2021-01`–`2023-11` val, `2023-12`–`2026-11` test) across 32 food commodities and 109 local markets.
  2. Serve predictions via a lightweight FastAPI serverless backend backed by compact JSON artifacts (`api/data/*.json`), keeping Vercel bundle size small and cold starts fast.
  3. Provide a clean, mobile-first Next.js UI featuring a **Price Board**, **Basket & Budget ("Worth of ₱")** calculator, and **Model Accuracy** comparison.
  4. Enforce strict Git branching: `main` ← `dev` ← `feat/*` (with bug fixes on `fix/*` → `dev` → verified → `main`).
- **Non-goals:** No user accounts, no database, no live ML training inside Vercel, no separate backend hosting server.
- **Anti-goals:** Zero test-set leakage; no heavy ML libraries (`pandas`, `numpy`, `scikit-learn`, `lightgbm`, `torch`) in root `requirements.txt`.

## 2. Architecture & Repo Layout
- `api/index.py` & `api/store.py` — FastAPI app reading `api/data/*.json` relative to `Path(__file__).resolve().parent / "data"`.
- `api/data/` — 6 compact JSON artifacts (`manifest.json`, `markets.json`, `commodities.json`, `forecasts.json`, `history.json`, `metrics.json`) generated identically by `ml/build_artifacts.py` and `notebooks/bantay_presyo_colab_pro.ipynb`.
- `ml/` — Shared leakage-free feature engineering (`features.py`), local artifact builder (`build_artifacts.py`), and Colab Pro notebook generator (`generate_colab_notebook.py`).
- `notebooks/bantay_presyo_colab_pro.ipynb` — Self-contained Colab Pro training notebook (LightGBM, CatBoost, XGBoost, Huber/Ridge, Optuna toggle, Global Multi-Commodity LightGBM, Quantile 10/90 intervals, conformal calibration, artifact zip export).
- `src/` — Next.js 15 App Router + Tailwind CSS v4 frontend.
- `vercel.json` — Rewrites `/api/py/:path*` → `/api/index.py` with `includeFiles: "api/data/**"`.
- `tests/` — `pytest` suites covering artifact contracts, notebook syntax validity, and FastAPI endpoints/edge cases.

## 3. ML Accuracy Upgrade Strategy
1. **Stationarity fix:** Predict monthly log-return $\log(P_t / P_{t-1})$ instead of raw peso levels; reconstruct $\hat{P}_t = P_{t-1} \cdot e^{\text{clip}(\hat{r}_t, -0.5, 0.5)}$.
2. **MAE-aligned objectives:** `regression_l1`, `MAE`, `reg:absoluteerror`, and `HuberRegressor`.
3. **Leakage-free features ($\le t-1$):** multi-horizon returns (`1, 2, 3, 6, 12`), return acceleration, mean-reversion ratios (`MA3, MA6, MA12`), rolling volatility (`3, 6, 12`), cyclic month harmonics, cross-market regional/national lag-1 & lag-3 returns, local price gap vs. regional/national medians, basket-wide inflation momentum, and `has_source_lag_1`.
4. **Validation shrinkage ensemble:** Blend candidate models with shrinkage $\alpha \in \{0.0, 0.25, 0.5, 0.75, 1.0\}$ selected on validation MAE, plus validation conformal `q90` intervals for `[low, high]` forecast bounds.

## 4. API Contract (`/api/py/*`)
- `GET /api/py/health`
- `GET /api/py/markets?q=...`
- `GET /api/py/commodities`
- `GET /api/py/prices?market_id=...&category=...&q=...`
- `GET /api/py/history?market_id=...&ticker=...`
- `POST /api/py/basket`
- `POST /api/py/budget`
- `GET /api/py/metrics`

## 5. UI Design System
- Palette: surface `#FAF8F4`, card `#FFFFFF`, ink `#16231F`, muted `#52605B`, primary green `#0F6E56`, price-up terracotta `#C84B31`, price-down emerald `#15803D`, border `#E5E0D5`.
- Font: `Plus Jakarta Sans` with `tabular-nums` on numeric values.
- Icons: `lucide-react` SVGs only, ≥44px touch targets, WCAG AA contrast, zero horizontal overflow.

## 6. Branching Workflow
- `main` ← verified releases from `dev` only (`--no-ff`).
- `dev` ← feature branches (`feat/*`) and bugfix branches (`fix/*`) (`--no-ff`).
- Any bug discovered on `dev` is fixed on a new `fix/<name>` branch, merged to `dev`, and re-verified before merging `dev` into `main`.
