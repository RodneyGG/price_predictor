"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Target, TrendingDown } from "lucide-react";
import { fetchMetrics } from "@/lib/api";
import type { MetricsResponse } from "@/lib/types";
import { CommodityIcon } from "./Icons";

const TICKER_CATEGORY_HINTS = (ticker: string, name: string): string => {
  const key = `${ticker} ${name}`.toLowerCase();
  if (key.includes("rice") || key.includes("maize") || key.includes("flour")) return "Grains";
  if (key.includes("egg") && !key.includes("eggplant")) return "Meat & Poultry";
  if (key.includes("meat") || key.includes("beef") || key.includes("pork") || key.includes("chicken"))
    return "Meat & Poultry";
  if (key.includes("fish") || key.includes("anchov") || key.includes("crab") || key.includes("shrimp"))
    return "Fish & Seafood";
  if (
    key.includes("banana") ||
    key.includes("mango") ||
    key.includes("calamansi") ||
    key.includes("coconut") ||
    key.includes("bean") ||
    key.includes("groundnut")
  )
    return "Fruits & Staples";
  return "Vegetables";
};

type MetricSort = "accuracy" | "improvement" | "mae" | "name";

export function ModelAccuracy() {
  const [data, setData] = useState<MetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<MetricSort>("accuracy");

  useEffect(() => {
    let active = true;
    fetchMetrics()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load metrics");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const rows = useMemo(() => {
    if (!data) return [];
    const copy = [...data.commodities];
    copy.sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "mae") return a.upgraded_mae - b.upgraded_mae;
      if (sortBy === "improvement") return b.mae_improvement_pct - a.mae_improvement_pct;
      return a.upgraded_mape - b.upgraded_mape;
    });
    return copy;
  }, [data, sortBy]);

  const overallStats = useMemo(() => {
    if (!data || data.commodities.length === 0) {
      return { avgMape: 0, overallAccuracy: 0 };
    }
    const avgMape =
      data.commodities.reduce((acc, item) => acc + item.upgraded_mape, 0) /
      data.commodities.length;
    return {
      avgMape,
      overallAccuracy: Math.max(0, 100 - avgMape),
    };
  }, [data]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-[var(--muted)]">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Loading model accuracy...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl bg-[var(--up-soft)] text-[var(--up)] p-4 text-sm font-medium">
        {error ?? "Unable to load model metrics."}
      </div>
    );
  }

  const s = data.summary;

  const renderRiceTrace = () => {
    const trace = data.bulacan_rice_trace;
    if (trace.length === 0) return null;
    const w = 720;
    const h = 230;
    const padL = 48;
    const padR = 16;
    const padT = 18;
    const padB = 30;
    const vals = trace.flatMap((t) => [t.actual, t.baseline, t.upgraded]);
    const yMin = Math.floor(Math.min(...vals) - 1);
    const yMax = Math.ceil(Math.max(...vals) + 1);
    const xOf = (i: number) => padL + (i / Math.max(trace.length - 1, 1)) * (w - padL - padR);
    const yOf = (v: number) => padT + (1 - (v - yMin) / Math.max(yMax - yMin, 1)) * (h - padT - padB);
    const path = (key: "actual" | "baseline" | "upgraded") =>
      trace.map((t, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(t[key]).toFixed(1)}`).join(" ");

    return (
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto"
        role="img"
        aria-label="Bulacan rice held-out test set predictions comparing actual, model forecast, and baseline"
      >
        {[yMin, (yMin + yMax) / 2, yMax].map((tick, i) => (
          <g key={i}>
            <line x1={padL} y1={yOf(tick)} x2={w - padR} y2={yOf(tick)} stroke="#E5E0D5" strokeDasharray="3 3" />
            <text x={padL - 8} y={yOf(tick) + 4} textAnchor="end" fontSize="11" fill="#52605B">
              ₱{tick.toFixed(0)}
            </text>
          </g>
        ))}
        <path d={path("baseline")} fill="none" stroke="#8B9490" strokeWidth="1.6" strokeDasharray="2 3" />
        <path d={path("actual")} fill="none" stroke="#16231F" strokeWidth="2.4" />
        <path d={path("upgraded")} fill="none" stroke="#0F6E56" strokeWidth="2.3" strokeDasharray="6 3" />
        <text x={padL} y={h - 8} fontSize="11" fill="#52605B">
          {trace[0]?.month}
        </text>
        <text x={w - padR} y={h - 8} textAnchor="end" fontSize="11" fill="#52605B">
          {trace[trace.length - 1]?.month}
        </text>
      </svg>
    );
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[var(--brand-soft)] border border-[var(--brand)]/25 p-4">
          <p className="text-xs font-semibold text-[var(--brand)] inline-flex items-center gap-1">
            <Target className="w-3.5 h-3.5" aria-hidden="true" /> Overall Model Accuracy
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[var(--brand)]">
            {overallStats.overallAccuracy.toFixed(1)}%
          </p>
          <p className="text-[11px] text-[var(--brand)]/80 mt-0.5 tabular-nums">
            Avg MAPE {overallStats.avgMape.toFixed(2)}% across {s.total_commodities} items
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] p-4">
          <p className="text-xs text-[var(--muted)]">Beats Baseline</p>
          <p className="text-2xl font-extrabold tabular-nums text-[var(--ink)]">
            {s.upgraded_wins.selected_model}/{s.total_commodities}
          </p>
          <p className="text-[11px] text-[var(--muted)] mt-0.5">
            commodities lower MAE than baseline
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] p-4">
          <p className="text-xs text-[var(--muted)] inline-flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5 text-[var(--down)]" aria-hidden="true" /> Avg MAE Drop
          </p>
          <p className="text-2xl font-extrabold tabular-nums text-[var(--down)]">
            {s.avg_mae_reduction_pct > 0 ? `+${s.avg_mae_reduction_pct}%` : `${s.avg_mae_reduction_pct}%`}
          </p>
          <p className="text-[11px] text-[var(--muted)] mt-0.5 tabular-nums">
            Median: +{s.median_mae_reduction_pct}% vs. baseline
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] p-4">
          <p className="text-xs text-[var(--muted)]">Held-Out Test Rows</p>
          <p className="text-2xl font-extrabold tabular-nums text-[var(--ink)]">
            {s.held_out_rows.toLocaleString()}
          </p>
          <p className="text-[11px] text-[var(--muted)] mt-0.5">{data.split.test}</p>
        </div>
      </div>

      {/* Pipeline Note & Chart */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[var(--ink)]">
              Bulacan Regular-Milled Rice · Held-Out Test Months
            </h3>
            <p className="text-xs text-[var(--muted)]">
              Train: {data.split.train} · Val: {data.split.validation} · Test: {data.split.test}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-xs font-medium">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#16231F] inline-block" aria-hidden="true" /> Actual
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#0F6E56] inline-block" aria-hidden="true" /> Model Forecast
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#8B9490] inline-block" aria-hidden="true" /> Baseline
            </span>
          </div>
        </div>
        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-3">
          {renderRiceTrace()}
        </div>
        <p className="text-xs text-[var(--muted)]">
          Active pipeline: <strong className="text-[var(--ink)]">{data.manifest.model_pipeline}</strong>. Overall accuracy is calculated as <span className="tabular-nums">100% − average MAPE</span> on held-out test months.
        </p>
      </section>

      {/* 32-Commodity Table */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] overflow-hidden">
        <div className="p-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[var(--ink)]">
            All 32 Commodities — Model Accuracy
          </h3>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as MetricSort)}
            aria-label="Sort model accuracy table"
            className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs sm:text-sm font-medium"
          >
            <option value="accuracy">Sort: Highest Accuracy</option>
            <option value="improvement">Sort: Biggest Gain</option>
            <option value="mae">Sort: Lowest Error (MAE)</option>
            <option value="name">Sort: Commodity Name</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-[var(--bg-surface)] border-b border-[var(--border)] text-left text-[var(--muted)]">
              <tr>
                <th className="py-3 px-4 font-semibold">Commodity</th>
                <th className="py-3 px-3 font-semibold text-right">Accuracy</th>
                <th className="py-3 px-3 font-semibold text-right">MAPE</th>
                <th className="py-3 px-3 font-semibold text-right">Test MAE</th>
                <th className="py-3 px-3 font-semibold text-right">vs. Baseline</th>
                <th className="py-3 px-4 font-semibold">Selected Method</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {rows.map((r) => {
                const accuracy = Math.max(0, 100 - r.upgraded_mape);
                return (
                  <tr key={r.ticker} className="hover:bg-[var(--bg-surface)]/70">
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <CommodityIcon
                          ticker={r.ticker}
                          category={TICKER_CATEGORY_HINTS(r.ticker, r.name)}
                          size="sm"
                        />
                        <div>
                          <div className="font-semibold text-[var(--ink)]">{r.name}</div>
                          <div className="text-[11px] text-[var(--muted)]">per {r.unit}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-bold text-[var(--brand)]">
                      {accuracy.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[var(--muted)]">
                      {r.upgraded_mape.toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[var(--ink)]">
                      ₱{r.upgraded_mae.toFixed(2)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right tabular-nums font-bold ${
                        r.mae_improvement_pct > 0
                          ? "text-[var(--down)]"
                          : r.mae_improvement_pct < 0
                            ? "text-[var(--up)]"
                            : "text-[var(--muted)]"
                      }`}
                    >
                      {r.mae_improvement_pct > 0 ? "+" : ""}
                      {r.mae_improvement_pct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[var(--muted)] whitespace-nowrap">
                      {r.upgraded_method}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
