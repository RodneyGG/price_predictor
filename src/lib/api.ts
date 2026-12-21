import type {
  BasketResponse,
  BudgetResponse,
  HealthResponse,
  HistoryResponse,
  MarketsResponse,
  MetricsResponse,
  PredictT2Response,
  PricesResponse,
} from "./types";

export const COLAB_NOTEBOOK_URL =
  "https://colab.research.google.com/drive/1hp0FUTqtByFLKuIesMDO9QkK5Tpq0_Pq?usp=sharing";

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (typeof errBody?.detail === "string") {
        detail = errBody.detail;
      }
    } catch {
      // keep default detail
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export function fetchHealth(): Promise<HealthResponse> {
  return apiFetch("/api/py/health");
}

export function fetchMarkets(): Promise<MarketsResponse> {
  return apiFetch("/api/py/markets");
}

export function fetchPrices(marketId: string): Promise<PricesResponse> {
  const params = new URLSearchParams({ market_id: marketId });
  return apiFetch(`/api/py/prices?${params.toString()}`);
}

export function fetchHistory(
  marketId: string,
  ticker: string,
): Promise<HistoryResponse> {
  const params = new URLSearchParams({ market_id: marketId, ticker });
  return apiFetch(`/api/py/history?${params.toString()}`);
}

export function estimateBasket(
  marketId: string,
  items: { ticker: string; qty: number }[],
): Promise<BasketResponse> {
  return apiFetch("/api/py/basket", {
    method: "POST",
    body: JSON.stringify({ market_id: marketId, items }),
  });
}

export function estimateBudget(
  marketId: string,
  budgetPhp: number,
): Promise<BudgetResponse> {
  return apiFetch("/api/py/budget", {
    method: "POST",
    body: JSON.stringify({ market_id: marketId, budget_php: budgetPhp }),
  });
}

export function fetchMetrics(marketId?: string): Promise<MetricsResponse> {
  if (!marketId) return apiFetch("/api/py/metrics");
  const params = new URLSearchParams({ market_id: marketId });
  return apiFetch(`/api/py/metrics?${params.toString()}`);
}

export function predictT2(
  marketId: string,
  ticker: string,
  priceT1: number,
): Promise<PredictT2Response> {
  return apiFetch("/api/py/predict-t2", {
    method: "POST",
    body: JSON.stringify({ market_id: marketId, ticker, price_t1: priceT1 }),
  });
}

export function formatPhp(amount: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatSignedPhp(amount: number): string {
  const sign = amount > 0 ? "+" : amount < 0 ? "-" : "";
  return `${sign}${formatPhp(Math.abs(amount))}`;
}

export function formatSignedPct(pct: number): string {
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)}%`;
}

const MONTHS_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatMonthYear(ym: string, short = false): string {
  const parts = ym.trim().split("-");
  if (parts.length !== 2) return ym;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  if (!Number.isInteger(monthIdx) || monthIdx < 0 || monthIdx > 11 || !/^\d{4}$/.test(year)) {
    return ym;
  }
  const names = short ? MONTHS_SHORT : MONTHS_FULL;
  return `${names[monthIdx]} ${year}`;
}
