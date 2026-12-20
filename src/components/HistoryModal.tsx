"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Minus, TrendingDown, TrendingUp, X } from "lucide-react";
import {
  fetchHistory,
  formatMonthYear,
  formatPhp,
  formatSignedPct,
  formatSignedPhp,
} from "@/lib/api";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import type { HistoryResponse } from "@/lib/types";
import { CommodityIcon } from "./Icons";

interface HistoryModalProps {
  marketId: string;
  ticker: string | null;
  onClose: () => void;
}

interface ChartSlot {
  idx: number;
  month: string;
  price: number | null;
  isForecast: boolean;
  low?: number;
  high?: number;
}

function buildNiceTicks(minVal: number, maxVal: number): { ticks: number[]; yMin: number; yMax: number } {
  const span = Math.max(maxVal - minVal, 1);
  const roughStep = span / 3;
  const step = [1, 2, 5, 10, 20, 50, 100, 200].find((s) => s >= roughStep) ?? 200;
  const yMin = Math.max(0, Math.floor(minVal / step) * step);
  const yMax = Math.ceil(maxVal / step) * step;
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax; v += step) {
    ticks.push(v);
  }
  return { ticks, yMin, yMax };
}

export function HistoryModal({ marketId, ticker, onClose }: HistoryModalProps) {
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useBodyScrollLock(Boolean(ticker));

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
    setHoveredIdx(null);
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

  const open = Boolean(ticker);

  const renderChart = (res: HistoryResponse) => {
    const slots: ChartSlot[] = [
      ...res.points.map((p, idx) => ({
        idx,
        month: p.month,
        price: p.price,
        isForecast: false,
      })),
      {
        idx: res.points.length,
        month: res.forecast.month,
        price: res.forecast.forecast,
        isForecast: true,
        low: res.forecast.low,
        high: res.forecast.high,
      },
    ];

    const validHist = slots.filter(
      (s): s is ChartSlot & { price: number } => !s.isForecast && s.price !== null,
    );
    if (validHist.length === 0) {
      return (
        <p className="py-10 text-center text-sm text-[var(--muted)]">
          No historical price points available for this market.
        </p>
      );
    }

    const totalSlots = slots.length;
    const w = 600;
    const h = 260;
    const padL = 56;
    const padR = 20;
    const padT = 36;
    const padB = 34;

    const allVals = [
      ...validHist.map((v) => v.price),
      res.forecast.low,
      res.forecast.high,
      res.forecast.forecast,
    ];
    const { ticks, yMin, yMax } = buildNiceTicks(Math.min(...allVals), Math.max(...allVals));

    const stepW = (w - padL - padR) / Math.max(totalSlots - 1, 1);
    const xOf = (idx: number) => padL + idx * stepW;
    const yOf = (val: number) => padT + (1 - (val - yMin) / Math.max(yMax - yMin, 1)) * (h - padT - padB);

    const histPath = validHist
      .map((pt, i) => `${i === 0 ? "M" : "L"}${xOf(pt.idx).toFixed(1)},${yOf(pt.price).toFixed(1)}`)
      .join(" ");

    const lastPt = validHist[validHist.length - 1];
    const midIdx = Math.floor(res.points.length / 2);
    const fx = xOf(res.points.length);
    const fy = yOf(res.forecast.forecast);
    const fLo = yOf(res.forecast.low);
    const fHi = yOf(res.forecast.high);
    const lx = xOf(lastPt.idx);
    const ly = yOf(lastPt.price);

    const selectSlotFromClientX = (clientX: number) => {
      const el = svgRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((clientX - rect.left) / rect.width) * w;
      const rawIdx = Math.round((svgX - padL) / stepW);
      setHoveredIdx(Math.max(0, Math.min(totalSlots - 1, rawIdx)));
    };

    const activeSlot = hoveredIdx !== null ? slots[hoveredIdx] ?? null : null;
    const prevValidPrice = (() => {
      if (!activeSlot || activeSlot.price === null) return null;
      for (let i = activeSlot.idx - 1; i >= 0; i -= 1) {
        if (slots[i]?.price !== null) return slots[i].price;
      }
      return null;
    })();
    const momDelta =
      activeSlot && activeSlot.price !== null && prevValidPrice !== null
        ? activeSlot.price - prevValidPrice
        : null;
    const momPct =
      momDelta !== null && prevValidPrice && prevValidPrice > 0
        ? (momDelta / prevValidPrice) * 100
        : null;

    // Clamped tooltip pill position inside SVG
    const pillW = 166;
    const pillH = 26;
    const activeX = activeSlot ? xOf(activeSlot.idx) : 0;
    const activeY = activeSlot && activeSlot.price !== null ? yOf(activeSlot.price) : 0;
    const pillX = Math.max(padL, Math.min(activeX - pillW / 2, w - padR - pillW));
    const pillY = Math.max(4, activeY - 38 < padT - 28 ? activeY + 12 : activeY - 38);

    return (
      <div className="space-y-2.5">
        {/* Interactive Hover Readout Strip */}
        <div className="min-h-[42px] rounded-xl bg-[var(--bg-card)] border border-[var(--border)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm transition-colors duration-150">
          {activeSlot ? (
            <>
              <div className="flex items-center gap-2">
                <span className="font-bold text-[var(--ink)]">
                  {formatMonthYear(activeSlot.month)}
                </span>
                {activeSlot.isForecast && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-bold">
                    Forecast
                  </span>
                )}
              </div>
              {activeSlot.price !== null ? (
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span className="font-extrabold text-[var(--brand)]">
                    {formatPhp(activeSlot.price)}
                    <span className="text-[var(--muted)] font-normal">/{res.commodity.unit}</span>
                  </span>
                  {activeSlot.isForecast && activeSlot.low !== undefined && activeSlot.high !== undefined && (
                    <span className="text-[11px] text-[var(--muted)]">
                      ({formatPhp(activeSlot.low)} – {formatPhp(activeSlot.high)})
                    </span>
                  )}
                  {momDelta !== null && momPct !== null && (
                    <span
                      className={`text-xs font-semibold ${
                        momDelta > 0
                          ? "text-[var(--up)]"
                          : momDelta < 0
                            ? "text-[var(--down)]"
                            : "text-[var(--muted)]"
                      }`}
                    >
                      {formatSignedPhp(momDelta)} ({formatSignedPct(momPct)})
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-[var(--muted)]">No data recorded</span>
              )}
            </>
          ) : (
            <>
              <span className="text-[var(--muted)]">
                Tap or drag along the chart to inspect any month
              </span>
              <span className="text-xs text-[var(--muted)] tabular-nums">
                {formatMonthYear(lastPt.month, true)} →{" "}
                <strong className="text-[var(--brand)]">
                  {formatMonthYear(res.forecast.month, true)}
                </strong>
              </span>
            </>
          )}
        </div>

        <svg
          ref={svgRef}
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-auto select-none touch-none cursor-crosshair"
          role="img"
          aria-label={`24-month price trend and next-month forecast for ${res.commodity.name} in ${res.market.name}`}
          onMouseLeave={() => setHoveredIdx(null)}
          onPointerDown={(e) => selectSlotFromClientX(e.clientX)}
          onPointerMove={(e) => {
            if (e.pointerType === "mouse" || e.buttons > 0) {
              selectSlotFromClientX(e.clientX);
            }
          }}
        >
          {ticks.map((t) => {
            const ty = yOf(t);
            return (
              <g key={t}>
                <line x1={padL} y1={ty} x2={w - padR} y2={ty} stroke="#E5E0D5" strokeDasharray="3 3" />
                <text x={padL - 8} y={ty + 4.5} textAnchor="end" fontSize="13" fill="#52605B">
                  ₱{t}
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

          {/* Active hover crosshair & point ring */}
          {activeSlot && (
            <g pointerEvents="none">
              <line
                x1={activeX}
                y1={padT}
                x2={activeX}
                y2={h - padB}
                stroke={activeSlot.isForecast ? "#0F6E56" : "#16231F"}
                strokeWidth="1.2"
                strokeDasharray="3 3"
                strokeOpacity="0.55"
              />
              {activeSlot.price !== null && (
                <>
                  <circle
                    cx={activeX}
                    cy={activeY}
                    r="9"
                    fill={activeSlot.isForecast ? "#0F6E56" : "#16231F"}
                    fillOpacity="0.16"
                  />
                  <circle
                    cx={activeX}
                    cy={activeY}
                    r="4.5"
                    fill={activeSlot.isForecast ? "#0F6E56" : "#16231F"}
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <rect
                    x={pillX}
                    y={pillY}
                    width={pillW}
                    height={pillH}
                    rx="13"
                    fill={activeSlot.isForecast ? "#0F6E56" : "#16231F"}
                  />
                  <text
                    x={pillX + pillW / 2}
                    y={pillY + 17}
                    textAnchor="middle"
                    fontSize="13"
                    fontWeight="700"
                    fill="#FFFFFF"
                  >
                    {formatMonthYear(activeSlot.month, true)} · ₱{activeSlot.price.toFixed(2)}
                  </text>
                </>
              )}
            </g>
          )}

          {/* Invisible interactive hit zones per month */}
          {slots.map((slot) => {
            const xLeft = Math.max(padL - stepW / 2, xOf(slot.idx) - stepW / 2);
            const xRight = Math.min(w - padR + stepW / 2, xOf(slot.idx) + stepW / 2);
            return (
              <rect
                key={slot.idx}
                x={xLeft}
                y={padT - 8}
                width={Math.max(xRight - xLeft, 10)}
                height={h - padT - padB + 16}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoveredIdx(slot.idx)}
                onClick={() => setHoveredIdx(slot.idx)}
              >
                <title>
                  {formatMonthYear(slot.month)}
                  {slot.price !== null ? `: ${formatPhp(slot.price)}` : ": No data"}
                  {slot.isForecast ? " (Forecast)" : ""}
                </title>
              </rect>
            );
          })}

          {/* X labels (spaced so they never overlap on phones) */}
          <text x={xOf(0)} y={h - 10} textAnchor="start" fontSize="13" fill="#52605B">
            {formatMonthYear(res.points[0]?.month ?? "", true)}
          </text>
          <text x={xOf(midIdx)} y={h - 10} textAnchor="middle" fontSize="13" fill="#52605B">
            {formatMonthYear(res.points[midIdx]?.month ?? "", true)}
          </text>
          <text x={fx} y={h - 10} textAnchor="end" fontSize="13" fontWeight="600" fill="#0F6E56">
            {formatMonthYear(res.forecast.month, true)}
          </text>
        </svg>
      </div>
    );
  };

  if (!mounted) return null;

  return createPortal(
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs overscroll-none p-0 sm:p-4 transition-[opacity,visibility] duration-300 ease-fluid ${
        open ? "opacity-100 visible pointer-events-auto" : "opacity-0 invisible pointer-events-none"
      }`}
      role="dialog"
      aria-modal={open}
      aria-label="Price trend details"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full sm:max-w-2xl max-h-[88dvh] sm:max-h-[90vh] rounded-t-2xl sm:rounded-2xl bg-[var(--bg-card)] border-t sm:border border-[var(--border)] shadow-2xl flex flex-col overflow-hidden transition-all duration-300 ease-fluid will-change-transform ${
          open ? "translate-y-0 sm:scale-100 opacity-100" : "translate-y-full sm:translate-y-3 sm:scale-[0.96] opacity-0"
        }`}
      >
        {/* Pinned Header with mobile drag handle */}
        <div className="shrink-0 pt-2.5 sm:pt-5 px-4 sm:px-6 pb-3 border-b border-[var(--border)]">
          <div className="w-10 h-1 rounded-full bg-[var(--border)] mx-auto mb-2.5 sm:hidden" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
              {data && (
                <CommodityIcon
                  ticker={data.commodity.ticker}
                  category={data.commodity.category}
                  size="md"
                />
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--brand)]">
                  24-Month Trend &amp; Forecast
                </p>
                <h2 className="text-base sm:text-xl font-bold text-[var(--ink)] leading-snug break-words">
                  {data ? `${data.commodity.name} (${data.commodity.unit})` : "Loading price history..."}
                </h2>
                {data && (
                  <p className="text-xs sm:text-sm text-[var(--muted)] truncate">
                    {data.market.name}, {data.market.region}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close trend dialog"
              className="shrink-0 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--border)] hover:bg-[var(--bg-subtle)] text-[var(--ink)] transition-all duration-150 active:scale-95 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 sm:px-6 py-3.5 sm:py-5 pb-safe">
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
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3 mb-3.5 sm:mb-4">
                <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-2.5 sm:p-3">
                  <p className="text-[11px] sm:text-xs text-[var(--muted)]">Latest</p>
                  <p className="text-base sm:text-lg font-bold tabular-nums">{formatPhp(data.forecast.latest)}</p>
                </div>
                <div className="rounded-xl bg-[var(--brand-soft)] border border-[var(--brand)]/20 p-2.5 sm:p-3">
                  <p className="text-[11px] sm:text-xs text-[var(--brand)] font-medium">
                    Forecast ({formatMonthYear(data.forecast.month, true)})
                  </p>
                  <p className="text-base sm:text-lg font-bold text-[var(--brand)] tabular-nums">
                    {formatPhp(data.forecast.forecast)}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-2.5 sm:p-3">
                  <p className="text-[11px] sm:text-xs text-[var(--muted)]">Expected low–high</p>
                  <p className="text-sm sm:text-base font-semibold tabular-nums">
                    {formatPhp(data.forecast.low)} – {formatPhp(data.forecast.high)}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-2.5 sm:p-3 mb-3.5 sm:mb-4">
                {renderChart(data)}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {data.forecast.delta > 0 ? (
                    <TrendingUp className="w-4 h-4 text-[var(--up)]" aria-hidden="true" />
                  ) : data.forecast.delta < 0 ? (
                    <TrendingDown className="w-4 h-4 text-[var(--down)]" aria-hidden="true" />
                  ) : (
                    <Minus className="w-4 h-4" aria-hidden="true" />
                  )}
                  Expected change:{" "}
                  <span className="tabular-nums font-semibold text-[var(--ink)]">
                    {formatSignedPhp(data.forecast.delta)} ({formatSignedPct(data.forecast.pct_change)})
                  </span>
                </span>
                <span>Model: {data.forecast.method}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
