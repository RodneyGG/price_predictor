export interface HealthResponse {
  status: string;
  release: string;
  latest_month: string;
  forecast_month: string;
  forecast_label: string;
  market_count: number;
  commodity_count: number;
  default_market_id: string;
  model_pipeline: string;
}

export interface Market {
  geo_id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
}

export interface MarketsResponse {
  default_market_id: string;
  count: number;
  markets: Market[];
}

export interface PriceItem {
  ticker: string;
  name: string;
  unit: string;
  category: string;
  default_qty: number;
  staple_weight: number;
  latest: number;
  forecast: number;
  low: number;
  high: number;
  delta: number;
  pct_change: number;
  method: string;
}

export interface PricesResponse {
  market: Market;
  latest_month: string;
  latest_label: string;
  forecast_month: string;
  forecast_label: string;
  currency: string;
  summary: {
    count: number;
    increases: number;
    decreases: number;
    unchanged: number;
  };
  items: PriceItem[];
}

export interface HistoryPoint {
  month: string;
  price: number | null;
}

export interface HistoryResponse {
  market: Market;
  commodity: {
    ticker: string;
    name: string;
    unit: string;
    category: string;
  };
  points: HistoryPoint[];
  forecast: {
    month: string;
    latest: number;
    forecast: number;
    low: number;
    high: number;
    delta: number;
    pct_change: number;
    method: string;
  };
}

export interface BasketItemResult {
  ticker: string;
  name: string;
  unit: string;
  category: string;
  qty: number;
  latest_unit_price: number;
  forecast_unit_price: number;
  low_unit_price: number;
  high_unit_price: number;
  latest_cost: number;
  forecast_cost: number;
  diff_php: number;
  method: string;
}

export interface BasketResponse {
  market: Market;
  latest_label: string;
  forecast_label: string;
  currency: string;
  items: BasketItemResult[];
  latest_total: number;
  forecast_total: number;
  low_total: number;
  high_total: number;
  diff_php: number;
  diff_pct: number;
}

export interface BudgetSuggestedItem {
  ticker: string;
  name: string;
  unit: string;
  qty: number;
  latest_unit_price: number;
  forecast_unit_price: number;
  latest_cost: number;
  forecast_cost: number;
}

export interface PurchasingPowerItem {
  ticker: string;
  name: string;
  unit: string;
  category: string;
  latest_unit_price: number;
  forecast_unit_price: number;
  latest_qty_affordable: number;
  forecast_qty_affordable: number;
  qty_diff: number;
  pct_change: number;
}

export interface BudgetResponse {
  market: Market;
  latest_label: string;
  forecast_label: string;
  currency: string;
  budget_php: number;
  suggested_basket: BudgetSuggestedItem[];
  suggested_total: number;
  suggested_latest_total: number;
  suggested_diff_php: number;
  remaining_php: number;
  purchasing_power: PurchasingPowerItem[];
}

export interface CommodityMetric {
  ticker: string;
  name: string;
  unit: string;
  latest_price_mae: number;
  colab_linear_mae: number;
  colab_tree_mae: number;
  upgraded_mae: number;
  upgraded_mape: number;
  upgraded_method: string;
  mae_improvement_pct: number;
  beats_baseline: boolean;
}

export interface MetricsResponse {
  manifest: HealthResponse & {
    latest_label: string;
    generated_at: string;
  };
  split: {
    train: string;
    validation: string;
    test: string;
  };
  summary: {
    total_commodities: number;
    held_out_rows: number;
    colab_baseline_wins: {
      linear_regression: number;
      decision_tree: number;
      selected_on_val: number;
    };
    upgraded_wins: {
      selected_model: number;
      ensemble: number;
    };
    avg_mae_reduction_pct: number;
    median_mae_reduction_pct: number;
  };
  commodities: CommodityMetric[];
  trace_market: Market;
  rice_trace: {
    month: string;
    actual: number;
    baseline: number;
    upgraded: number;
  }[];
  bulacan_rice_trace: {
    month: string;
    actual: number;
    baseline: number;
    colab_linear: number;
    upgraded: number;
  }[];
}

export interface PredictT2Response {
  market: Market;
  commodity: {
    ticker: string;
    name: string;
    unit: string;
    category: string;
  };
  latest_month: string;
  latest_label: string;
  latest_price: number;
  t1_month: string;
  t1_label: string;
  t1_model_forecast: number;
  t1_input_price: number;
  t2_month: string;
  t2_label: string;
  forecast: number;
  low: number;
  high: number;
  delta_vs_t1: number;
  pct_vs_t1: number;
  delta_vs_latest: number;
  pct_vs_latest: number;
  method: string;
}
