# Bantay Presyo

Philippine wet-market (*palengke*) monthly food price predictor built with **Next.js (App Router)** + **FastAPI** (Vercel Python Serverless) and powered by an upgraded **Colab Pro** ML pipeline using the World Bank Philippines RTFP dataset (`PHL_2021_RTFP_v02_M`).

- **Live App:** https://pricepredictor.vercel.app
- **Training Notebook:** [Open in Google Colab](https://colab.research.google.com/drive/1hp0FUTqtByFLKuIesMDO9QkK5Tpq0_Pq?usp=sharing)

## Features
- **Price Board:** Next-month price forecasts, expected `[low – high]` ranges, and % change across 109 local Philippine markets and 32 food commodities (default: Bulacan).
- **24-Month Trend Modal:** Historical closing prices plus next-month forecast interval.
- **Basket & Budget ("Worth of ₱"):**
  - *My Budget:* Enter any peso amount (e.g., `₱500` or `₱1,000`) to see a suggested staple basket within budget and exact purchasing power per item now vs. next month.
  - *My Basket:* Build a custom grocery list and compare latest vs. forecast totals.
- **Model Accuracy:** Held-out test accuracy (`2023-12`–`2026-11`) across 32 food commodities using tuned **Linear Regression & Decision Tree (log-returns)** models.

## Project Structure
```text
api/
  index.py        # FastAPI app (Vercel Python serverless + local uvicorn)
  store.py        # Artifact loader & basket/budget logic
  data/           # Compact JSON artifacts exported by Colab Pro / ml/build_artifacts.py
ml/
  features.py     # Shared leakage-free feature engineering & World Bank loader
  build_artifacts.py
  generate_colab_notebook.py
notebooks/
  bantay_presyo_colab_pro.ipynb   # Self-contained Colab Pro GPU training notebook
src/              # Next.js 15 App Router + Tailwind CSS v4 frontend
tests/            # pytest suites for artifacts, notebook, and FastAPI endpoints
vercel.json       # Vercel rewrites & Python function includeFiles config
```

## Local Development

### 1. Python environment & FastAPI backend
```bash
uv venv .venv
uv pip install --python .venv/bin/python -r requirements-ml.txt
.venv/bin/uvicorn api.index:app --reload --port 8000
```

### 2. Next.js frontend
```bash
npm install
npm run dev
```
Open `http://localhost:3000`. In development, `next.config.ts` proxies `/api/py/*` to `http://127.0.0.1:8000/api/py/*`.

### 3. Tests & build checks
```bash
.venv/bin/python -m pytest tests/ -v
npx tsc --noEmit
npm run build
```

## Retraining in Google Colab
1. Open the hosted notebook: [Open in Google Colab](https://colab.research.google.com/drive/1hp0FUTqtByFLKuIesMDO9QkK5Tpq0_Pq?usp=sharing) (or upload `notebooks/bantay_presyo_colab_pro.ipynb`).
2. Run all cells — uses only standard `scikit-learn` (`LinearRegression` and `DecisionTreeRegressor`) with no extra package installs required.
3. The final cell exports `bantay_presyo_artifacts.zip` containing the 6 JSON files (`manifest.json`, `markets.json`, `commodities.json`, `forecasts.json`, `history.json`, `metrics.json`).
4. Replace `api/data/*.json` on a new feature branch (`feat/update-model-artifacts`), run tests, merge to `dev`, verify, then merge to `main`.

To regenerate artifacts locally without Colab:
```bash
.venv/bin/python ml/build_artifacts.py
```

## Deploying to Vercel
1. Connect `RodneyGG/price_predictor` to Vercel.
2. No extra environment variables or monorepo root settings required — Vercel auto-detects Next.js and `api/index.py` using `vercel.json` and root `requirements.txt`.
3. Note: root `requirements.txt` intentionally contains **only** `fastapi`, `pydantic`, and `uvicorn` to keep serverless cold starts fast and well under Vercel's size limit.

## Git Branching Policy
- `main` — Production-ready releases only (merged from `dev` with `--no-ff`).
- `dev` — Integration branch; all work merges here first via `--no-ff`.
- `feat/<name>` — New features branched off `dev`.
- `fix/<name>` — Bug fixes branched off `dev`, verified on `dev`, then merged into `main`.

## Dataset Reference
Andrée, B. P. J. (2021). *Monthly food price estimates by product and market* (Version 2026-11-18). `PHL_2021_RTFP_v02_M`. World Bank Microdata Library.
