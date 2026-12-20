"use client";

import { useEffect, useState } from "react";
import { Loader2, TrendingDown, TrendingUp, Minus, X } from "lucide-react";
import { fetchHistory, formatPhp, formatSignedPct } from "@/lib/api";
import type { HistoryResponse } from "@/lib/types";
import { CommodityIcon } from "./Icons";

interface HistoryModalProps {
  marketId: string;
  ticker: string | null;
  onClose: () => void;
}

export function HistoryModal({ marketId, ticker, onClose }: HistoryModalProps) {
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ticker) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ticker, onClose]);

  useEffect(() => {
    if (!ticker) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchHistory(marketId, ticker)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load history");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [marketId, ticker]);

  if (!ticker) return null;

  const renderChart = (res: HistoryResponse) => {
    const valid = res.points
      .map((p, idx) => ({ ...p, idx }))
      .filter((p): p is { month: string; price: number; idx: number } => p.price !== null);
    if (valid.length === 0) {
      return (
        <p className="py-10 text-center text-sm text-[var(--muted)]">
          No historical price points available for this market.
        </p>
      );
    }

    const totalSlots = res.points.length + 1;
    const w = 640;
    const h = 240;
    const padL = 52;
    const padR = 24;
    const padT = 20;
    const padB = 34;

    const allVals = [
      ...valid.map((v) => v.price),
      res.forecast.low,
      res.forecast.high,
      res.forecast.forecast,
    ];
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals);
    const span = Math.max(maxVal - minVal, 1);
    const yMin = Math.max(0, minVal - span * 0.12);
    const yMax = maxVal + span * 0.12;

    const xOf = (idx: number) => padL + (idx / Math.max(totalSlots - 1, 1)) * (w - padL - padR);
    const yOf = (val: number) => padT + (1 - (val - yMin) / Math.max(yMax - yMin, 1)) * (h - padT - padB);

    const histPath = valid
      .map((pt, i) => `${i === 0 ? "M" : "L"}${xOf(pt.idx).toFixed(1)},${yOf(pt.price).toFixed(1)}`)
      .join(" ");

    const lastPt = valid[valid.length - 1];
    const fx = xOf(res.points.length);
    const fy = yOf(res.forecast.forecast);
    const fLo = yOf(res.forecast.low);
    const fHi = yOf(res.forecast.high);
    const lx = xOf(lastPt.idx);
    const ly = yOf(lastPt.price);

    const ticks = [yMin, (yMin + yMax) / 2, yMax];

    return (
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto"
        role="img"
        aria-label={`24-month price trend and next-month forecast for ${res.commodity.name} in ${res.market.name}`}
      >
        {ticks.map((t, i) => {
          const ty = yOf(t);
          return (
            <g key={i}>
              <line x1={padL} y1={ty} x2={w - padR} y2={ty} stroke="#E5E0D5" strokeDasharray="3 3" />
              <text x={padL - 8} y={ty + 4} textAnchor="end" fontSize="11" fill="#52605B">
                ₱{t.toFixed(0)}
              </text>
            </g>
          );
        })}

        {/* Forecast interval band */}
        <polygon
          points={`${lx.toFixed(1)},${ly.toFixed(1)} ${fx.toFixed(1)},${fHi.toFixed(1)} ${fx.toFixed(1)},${fLo.toFixed(1)}`}
          fill="#0F6E56"
          fillOpacity="0.14"
        />

        {/* Historical series */}
        <path d={histPath} fill="none" stroke="#16231F" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

        {/* Forecast segment */}
        <line
          x1={lx}
          y1={ly}
          x2={fx}
          y2={fy}
          stroke="#0F6E56"
          strokeWidth="2.5"
          strokeDasharray="5 4"
        />

        {/* Vertical range whisker */}
        <line x1={fx} y1={fHi} x2={fx} y2={fLo} stroke="#0F6E56" strokeWidth="2" />
        <circle cx={fx} cy={fHi} r="3" fill="#0F6E56" />
        <circle cx={fx} cy={fLo} r="3" fill="#0F6E56" />
        <circle cx={lx} cy={ly} r="4" fill="#16231F" />
        <circle cx={fx} cy={fy} r="5" fill="#0F6E56" stroke="#FFFFFF" strokeWidth="2" />

        {/* X labels */}
        <text x={xOf(0)} y={h - 10} textAnchor="start" fontSize="11" fill="#52605B">
          {res.points[0]?.month}
        </text>
        <text x={lx} y={h - 10} textAnchor="middle" fontSize="11" fill="#52605B">
          {lastPt.month}
        </text>
        <text x={fx} y={h - 10} textAnchor="end" fontSize="11" fontWeight="600" fill="#0F6E56">
          {res.forecast.month}
        </text>
      </svg>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Price trend details"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] shadow-xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto pb-safe">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-start gap-3">
            {data && (
              <CommodityIcon
                ticker={data.commodity.ticker}
                category={data.commodity.category}
                size="lg"
              />
            )}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
                24-Month Trend & Forecast
              </p>
              <h2 className="text-lg sm:text-xl font-bold text-[var(--ink)]">
                {data ? `${data.commodity.name} (${data.commodity.unit})` : "Loading price history..."}
              </h2>
              {data && (
                <p className="text-sm text-[var(--muted)]">
                  {data.market.name}, {data.market.region}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trend dialog"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--border)] hover:bg-[var(--bg-subtle)] text-[var(--ink)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-16 text-[var(--muted)]">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading trend data...</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-[var(--up-soft)] text-[var(--up)] p-4 text-sm font-medium">
            {error}
          </div>
        )}

        {!loading && !error && data && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-5">
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-3">
                <p className="text-xs text-[var(--muted)]">Latest</p>
                <p className="text-lg font-bold tabular-nums">{formatPhp(data.forecast.latest)}</p>
              </div>
              <div className="rounded-xl bg-[var(--brand-soft)] border border-[var(--brand)]/20 p-3">
                <p className="text-xs text-[var(--brand)] font-medium">
                  Forecast ({data.forecast.month})
                </p>
                <p className="text-lg font-bold text-[var(--brand)] tabular-nums">
                  {formatPhp(data.forecast.forecast)}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-3">
                <p className="text-xs text-[var(--muted)]">Expected Range</p>
                <p className="text-sm sm:text-base font-semibold tabular-nums">
                  {formatPhp(data.forecast.low)} – {formatPhp(data.forecast.high)}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 mb-4">
              {renderChart(data)}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                {data.forecast.delta > 0 ? (
                  <TrendingUp className="w-4 h-4 text-[var(--up)]" />
                ) : data.forecast.delta < 0 ? (
                  <TrendingDown className="w-4 h-4 text-[var(--down)]" />
                ) : (
                  <Minus className="w-4 h-4" />
                )}
                Expected change:{" "}
                <span className="tabular-nums font-semibold text-[var(--ink)]">
                  {formatSignedPct(data.forecast.pct_change)}
                </span>
              </span>
              <span>Model: {data.forecast.method}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
