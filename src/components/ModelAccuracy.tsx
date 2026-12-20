"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, Target, TrendingDown } from "lucide-react";
import { COLAB_NOTEBOOK_URL, fetchMetrics, formatMonthYear, formatPhp } from "@/lib/api";
import type { MetricsResponse } from "@/lib/types";
import { CommodityIcon } from "./Icons";

const TICKER_CATEGORY_HINTS = (ticker: string, name: string): string => {
  const key = `${ticker} ${name}`.toLowerCase();
  if (key.includes("rice") || key.includes("maize") || key.includes("flour")) return "Grains";
  if (key.includes("egg") && !key.includes("eggplant")) return "Meat, Poultry & Eggs";
  if (key.includes("meat") || key.includes("beef") || key.includes("pork") || key.includes("chicken"))
    return "Meat, Poultry & Eggs";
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

function buildNiceTicks(minVal: number, maxVal: number): { ticks: number[]; yMin: number; yMax: number } {
  const span = Math.max(maxVal - minVal, 1);
  const roughStep = span / 3;
  const step = [1, 2, 5, 10, 20, 50, 100].find((s) => s >= roughStep) ?? 100;
  const yMin = Math.max(0, Math.floor(minVal / step) * step);
  const yMax = Math.ceil(maxVal / step) * step;
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax; v += step) {
    ticks.push(v);
  }
  return { ticks, yMin, yMax };
}

type MetricSort = "accuracy" | "improvement" | "mae" | "name";

export function ModelAccuracy({ marketId }: { marketId?: string }) {
  const [data, setData] = useState<MetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<MetricSort>("accuracy");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setHoveredIdx(null);
    fetchMetrics(marketId)
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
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
  }, [marketId]);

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

  if (loading && !data) {
    return (
      <div className="space-y-5" aria-hidden="true">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl skeleton-shimmer" />
          ))}
        </div>
        <div className="h-72 rounded-2xl skeleton-shimmer" />
        <div className="flex items-center justify-center gap-2 text-sm text-[var(--muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading model accuracy...</span>
        </div>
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
  const testParts = data.split.test.split(" to ");
  const testLabel =
    testParts.length === 2
      ? `${formatMonthYear(testParts[0], true)} – ${formatMonthYear(testParts[1], true)}`
      : data.split.test;

  const marketName = data.trace_market?.name ?? "Bulacan";

  const renderRiceTrace = () => {
    const trace = data.rice_trace ?? data.bulacan_rice_trace;
    if (trace.length === 0) return null;
    const w = 720;
    const h = 240;
    const padL = 48;
    const padR = 16;
    const padT = 28;
    const padB = 32;
    const vals = trace.flatMap((t) => [t.actual, t.baseline, t.upgraded]);
    const { ticks, yMin, yMax } = buildNiceTicks(Math.min(...vals), Math.max(...vals));
    const stepW = (w - padL - padR) / Math.max(trace.length - 1, 1);
    const xOf = (i: number) => padL + i * stepW;
    const yOf = (v: number) => padT + (1 - (v - yMin) / Math.max(yMax - yMin, 1)) * (h - padT - padB);
    const path = (key: "actual" | "baseline" | "upgraded") =>
      trace.map((t, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(t[key]).toFixed(1)}`).join(" ");

    const active = hoveredIdx !== null ? trace[hoveredIdx] ?? null : null;
    const activeX = hoveredIdx !== null ? xOf(hoveredIdx) : 0;

    return (
      <div className="space-y-2.5">
        <div className="min-h-[42px] rounded-xl bg-[var(--bg-card)] border border-[var(--border)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm transition-colors duration-150">
          {active ? (
            <>
              <span className="font-bold text-[var(--ink)]">{formatMonthYear(active.month)}</span>
              <div className="flex flex-wrap items-center gap-3 tabular-nums text-xs sm:text-sm">
                <span>
                  Actual: <strong className="text-[var(--ink)]">{formatPhp(active.actual)}</strong>
                </span>
                <span>
                  Forecast: <strong className="text-[var(--brand)]">{formatPhp(active.upgraded)}</strong>
                </span>
                <span className="text-[var(--muted)]">
                  Last-mo guess: <strong>{formatPhp(active.baseline)}</strong>
                </span>
              </div>
            </>
          ) : (
            <>
              <span className="text-[var(--muted)]">
                Hover or tap any month to compare actual vs. forecast price
              </span>
              <span className="text-xs text-[var(--muted)] tabular-nums">{testLabel}</span>
            </>
          )}
        </div>

        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-auto select-none"
          role="img"
          aria-label={`${marketName} rice past test months comparing actual, model forecast, and last-month guess`}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={padL} y1={yOf(tick)} x2={w - padR} y2={yOf(tick)} stroke="#E5E0D5" strokeDasharray="3 3" />
              <text x={padL - 8} y={yOf(tick) + 4} textAnchor="end" fontSize="11" fill="#52605B">
                ₱{tick}
              </text>
            </g>
          ))}
          <path d={path("baseline")} fill="none" stroke="#8B9490" strokeWidth="1.6" strokeDasharray="2 3" />
          <path d={path("actual")} fill="none" stroke="#16231F" strokeWidth="2.4" />
          <path d={path("upgraded")} fill="none" stroke="#0F6E56" strokeWidth="2.3" strokeDasharray="6 3" />

          {active && (
            <g pointerEvents="none">
              <line
                x1={activeX}
                y1={padT}
                x2={activeX}
                y2={h - padB}
                stroke="#0F6E56"
                strokeWidth="1.2"
                strokeDasharray="3 3"
                strokeOpacity="0.6"
              />
              <circle cx={activeX} cy={yOf(active.baseline)} r="3.5" fill="#8B9490" stroke="#FFFFFF" strokeWidth="1.5" />
              <circle cx={activeX} cy={yOf(active.actual)} r="4.5" fill="#16231F" stroke="#FFFFFF" strokeWidth="2" />
              <circle cx={activeX} cy={yOf(active.upgraded)} r="4.5" fill="#0F6E56" stroke="#FFFFFF" strokeWidth="2" />
            </g>
          )}

          {trace.map((pt, i) => {
            const xLeft = Math.max(padL - stepW / 2, xOf(i) - stepW / 2);
            const xRight = Math.min(w - padR + stepW / 2, xOf(i) + stepW / 2);
            return (
              <rect
                key={pt.month}
                x={xLeft}
                y={padT - 8}
                width={Math.max(xRight - xLeft, 8)}
                height={h - padT - padB + 16}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoveredIdx(i)}
                onClick={() => setHoveredIdx(i)}
              >
                <title>
                  {formatMonthYear(pt.month)} — Actual: {formatPhp(pt.actual)}, Forecast: {formatPhp(pt.upgraded)}
                </title>
              </rect>
            );
          })}

          <text x={padL} y={h - 8} fontSize="11" fill="#52605B">
            {formatMonthYear(trace[0]?.month ?? "", true)}
          </text>
          <text x={w - padR} y={h - 8} textAnchor="end" fontSize="11" fill="#52605B">
            {formatMonthYear(trace[trace.length - 1]?.month ?? "", true)}
          </text>
        </svg>
      </div>
    );
  };

  return (
    <div className={`space-y-5 transition-opacity duration-200 ease-fluid ${loading ? "opacity-60" : "opacity-100"}`}>
      {/* KPI Summary Cards — plain everyday language, equal height */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[var(--brand-soft)] border border-[var(--brand)]/25 shadow-xs p-4 flex flex-col justify-between gap-1 transition-all duration-200 ease-fluid hover:-translate-y-0.5 hover:shadow-sm">
          <p className="text-xs font-semibold text-[var(--brand)] inline-flex items-center gap-1">
            <Target className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> Overall Accuracy
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[var(--brand)]">
            {overallStats.overallAccuracy.toFixed(1)}%
          </p>
          <p className="text-[11px] text-[var(--brand)]/80 tabular-nums">
            Avg ~{overallStats.avgMape.toFixed(1)}% off across {s.total_commodities} foods
          </p>
        </div>

        <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] shadow-xs p-4 flex flex-col justify-between gap-1 transition-all duration-200 ease-fluid hover:-translate-y-0.5 hover:shadow-sm">
          <p className="text-xs font-semibold text-[#1D4ED8] inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" /> Beats Last-Mo Guess
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[#1E3A8A]">
            {s.upgraded_wins.selected_model}/{s.total_commodities}
          </p>
          <p className="text-[11px] text-[#1D4ED8]/80">
            closer than repeating last month
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--down-soft)] border border-[var(--down)]/20 shadow-xs p-4 flex flex-col justify-between gap-1 transition-all duration-200 ease-fluid hover:-translate-y-0.5 hover:shadow-sm">
          <p className="text-xs font-semibold text-[var(--down)] inline-flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5 text-[var(--down)] shrink-0" aria-hidden="true" /> Average Error Cut
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[var(--down)]">
            {s.avg_mae_reduction_pct > 0 ? `+${s.avg_mae_reduction_pct}%` : `${s.avg_mae_reduction_pct}%`}
          </p>
          <p className="text-[11px] text-[var(--down)]/80 tabular-nums">
            vs. simple guessing
          </p>
        </div>

        <div className="rounded-2xl bg-[#FAF5EB] border border-[#E9D8B4] shadow-xs p-4 flex flex-col justify-between gap-1 transition-all duration-200 ease-fluid hover:-translate-y-0.5 hover:shadow-sm">
          <p className="text-xs font-semibold text-[#92400E]">Prices Tested</p>
          <p className="text-2xl sm:text-3xl font-extrabold tabular-nums text-[#78350F]">
            {s.held_out_rows.toLocaleString()}
          </p>
          <p className="text-[11px] text-[#92400E]/80 tabular-nums">
            {testLabel}
          </p>
        </div>
      </div>

      {/* Chart */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[var(--ink)]">
              {marketName} Regular-Milled Rice · Past Accuracy Check
            </h3>
            <p className="text-xs text-[var(--muted)]">
              How closely the model tracked real monthly rice prices on unseen months.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-xs font-medium">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#16231F] inline-block" aria-hidden="true" /> Actual
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#0F6E56] inline-block" aria-hidden="true" /> Forecast
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#8B9490] inline-block" aria-hidden="true" /> Last-Mo Guess
            </span>
          </div>
        </div>
        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-3">
          {renderRiceTrace()}
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-0.5">
          <p className="text-xs text-[var(--muted)]">
            Tested on unseen past months ({testLabel}). Higher accuracy means predicted prices stay closer to real palengke prices. Powered by <strong className="text-[var(--ink)]">{data.manifest.model_pipeline}</strong>.
          </p>
          <a
            href={COLAB_NOTEBOOK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 rounded-full border border-[var(--brand)]/25 bg-[var(--brand-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--brand)] hover:bg-[var(--brand)] hover:text-white transition-all duration-200 ease-fluid active:scale-[0.98]"
          >
            <span>Open Colab Notebook</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* 32-Commodity Table */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] overflow-hidden">
        <div className="p-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[var(--ink)]">
              Accuracy for All 32 Foods
            </h3>
            <p className="text-xs text-[var(--muted)]">
              Compare how close each food&apos;s forecast is to its real price.
            </p>
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as MetricSort)}
            aria-label="Sort model accuracy table"
            className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs sm:text-sm font-medium"
          >
            <option value="accuracy">Sort: Highest Accuracy</option>
            <option value="improvement">Sort: Biggest Improvement</option>
            <option value="mae">Sort: Smallest Peso Gap</option>
            <option value="name">Sort: Food Name</option>
          </select>
        </div>
        <p className="px-4 py-1.5 text-[11px] text-[var(--muted)] bg-[var(--bg-surface)]/70 border-b border-[var(--border)] sm:hidden">
          Swipe table left/right to see all columns →
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-[var(--bg-surface)] border-b border-[var(--border)] text-left text-[var(--muted)]">
              <tr>
                <th className="py-3 px-4 font-semibold">Commodity</th>
                <th className="py-3 px-3 font-semibold text-right">Accuracy</th>
                <th className="py-3 px-3 font-semibold text-right">Avg Error</th>
                <th className="py-3 px-3 font-semibold text-right">Avg Peso Gap</th>
                <th className="py-3 px-3 font-semibold text-right">vs. Last Month</th>
                <th className="py-3 px-4 font-semibold">Model Used</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {rows.map((r) => {
                const accuracy = Math.max(0, 100 - r.upgraded_mape);
                const isTree = r.upgraded_method === "Decision Tree";
                return (
                  <tr key={r.ticker} className="transition-colors duration-150 hover:bg-[var(--bg-surface)]/70">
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
                      ±{r.upgraded_mape.toFixed(1)}%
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
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          isTree
                            ? "bg-amber-50 text-amber-800 border border-amber-200"
                            : "bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand)]/20"
                        }`}
                      >
                        {r.upgraded_method}
                      </span>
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
