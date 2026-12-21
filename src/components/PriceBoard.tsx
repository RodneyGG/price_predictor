"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  LineChart,
  Minus,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatPhp, formatSignedPct, formatSignedPhp } from "@/lib/api";
import type { PriceItem, PricesResponse } from "@/lib/types";
import { CategoryIcon, CommodityIcon, getCategoryPalette } from "./Icons";

const CATEGORIES = [
  "All",
  "Grains",
  "Meat, Poultry & Eggs",
  "Fish & Seafood",
  "Vegetables",
  "Fruits & Staples",
];

const KG_STEPS = [0.25, 0.5, 1];

type SortKey = "name" | "name_desc" | "price_asc" | "price_desc" | "drop" | "rise";
type DirectionFilter = "all" | "drop" | "rise";

interface PriceBoardProps {
  data: PricesResponse;
  basketTickers: Record<string, number>;
  kgStep: number;
  onChangeKgStep: (step: number) => void;
  onToggleBasket: (item: PriceItem) => void;
  onUpdateQty: (ticker: string, qty: number) => void;
  onRemoveItem: (ticker: string) => void;
  onQuickBudget: (amount: number) => void;
  onOpenTrend: (ticker: string) => void;
  onOpenSimulator?: () => void;
}

export function PriceBoard({
  data,
  basketTickers,
  kgStep,
  onChangeKgStep,
  onToggleBasket,
  onUpdateQty,
  onRemoveItem,
  onQuickBudget,
  onOpenTrend,
  onOpenSimulator,
}: PriceBoardProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [direction, setDirection] = useState<DirectionFilter>("all");
  const [sortBy, setSortBy] = useState<SortKey>("name");

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: data.items.length };
    for (const item of data.items) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [data.items]);

  const { topDrop, topHike } = useMemo(() => {
    if (data.items.length === 0) return { topDrop: null, topHike: null };
    const sorted = [...data.items].sort((a, b) => a.pct_change - b.pct_change);
    const drop = sorted[0]?.pct_change < 0 ? sorted[0] : null;
    const hike = sorted[sorted.length - 1]?.pct_change > 0 ? sorted[sorted.length - 1] : null;
    return { topDrop: drop, topHike: hike };
  }, [data.items]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = data.items.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (direction === "drop" && item.delta >= 0) return false;
      if (direction === "rise" && item.delta <= 0) return false;
      if (
        needle &&
        !item.name.toLowerCase().includes(needle) &&
        !item.category.toLowerCase().includes(needle)
      ) {
        return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === "name_desc") return b.name.localeCompare(a.name);
      if (sortBy === "rise") return b.pct_change - a.pct_change;
      if (sortBy === "drop") return a.pct_change - b.pct_change;
      if (sortBy === "price_asc") return a.forecast - b.forecast;
      if (sortBy === "price_desc") return b.forecast - a.forecast;
      return a.name.localeCompare(b.name);
    });
    return sorted;
  }, [data.items, query, category, direction, sortBy]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Symmetric Market Hero */}
      <section className="rounded-2xl bg-gradient-to-br from-[#F1F9F6] via-[#FFFFFF] to-[#FDF9F0] border border-[var(--brand)]/20 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] font-bold">
                {data.forecast_label}
              </span>
              <span className="text-[var(--muted)] truncate">{data.market.region}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink)] leading-tight">
              {data.market.name} Wet Market
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium tabular-nums">
              <span className="text-[var(--muted)]">{data.summary.count} tracked</span>
              <span className="text-[var(--up)] inline-flex items-center gap-1 font-semibold">
                <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                {data.summary.increases} rising
              </span>
              <span className="text-[var(--down)] inline-flex items-center gap-1 font-semibold">
                <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                {data.summary.decreases} dropping
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onQuickBudget(500)}
              className="flex-1 sm:flex-initial min-h-[42px] px-4 rounded-xl bg-[var(--brand)] text-white text-xs sm:text-sm font-semibold hover:bg-[var(--brand-hover)] hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] inline-flex items-center justify-center gap-1.5 transition-all duration-200 ease-fluid whitespace-nowrap cursor-pointer"
            >
              <Wallet className="w-4 h-4" aria-hidden="true" />
              Worth of ₱500
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onQuickBudget(1000)}
              className="flex-1 sm:flex-initial min-h-[42px] px-4 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand)]/20 text-xs sm:text-sm font-semibold hover:bg-[var(--brand)]/15 hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] inline-flex items-center justify-center gap-1.5 transition-all duration-200 ease-fluid whitespace-nowrap cursor-pointer"
            >
              Worth of ₱1,000
            </button>
            {onOpenSimulator && (
              <button
                type="button"
                onClick={onOpenSimulator}
                className="w-full sm:w-auto min-h-[42px] px-3.5 rounded-xl bg-[var(--bg-card)] text-[var(--ink)] border border-[var(--border)] text-xs sm:text-sm font-semibold hover:border-[var(--brand)]/45 hover:text-[var(--brand)] hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] inline-flex items-center justify-center gap-1.5 transition-all duration-200 ease-fluid whitespace-nowrap cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                Price Simulator
              </button>
            )}
          </div>
        </div>

        {/* Symmetric 2-Column Top Movers */}
        {(topDrop || topHike) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-[var(--border)]">
            {topDrop && (
              <button
                type="button"
                onClick={() => onOpenTrend(topDrop.ticker)}
                className="rounded-xl bg-[var(--down-soft)]/70 border border-[var(--down)]/20 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:border-[var(--down)]/40 hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] transition-all duration-200 ease-fluid cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CommodityIcon ticker={topDrop.ticker} category={topDrop.category} size="sm" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--down)]">
                      Best Value Drop
                    </p>
                    <p className="text-sm font-bold text-[var(--ink)] truncate">{topDrop.name}</p>
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <p className="text-sm font-extrabold text-[var(--down)]">
                    {formatSignedPct(topDrop.pct_change)}
                  </p>
                  <p className="text-[11px] text-[var(--muted)]">{formatPhp(topDrop.forecast)}</p>
                </div>
              </button>
            )}

            {topHike && (
              <button
                type="button"
                onClick={() => onOpenTrend(topHike.ticker)}
                className="rounded-xl bg-[var(--up-soft)]/70 border border-[var(--up)]/20 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:border-[var(--up)]/40 hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] transition-all duration-200 ease-fluid cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CommodityIcon ticker={topHike.ticker} category={topHike.category} size="sm" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--up)]">
                      Biggest Price Hike
                    </p>
                    <p className="text-sm font-bold text-[var(--ink)] truncate">{topHike.name}</p>
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <p className="text-sm font-extrabold text-[var(--up)]">
                    {formatSignedPct(topHike.pct_change)}
                  </p>
                  <p className="text-[11px] text-[var(--muted)]">{formatPhp(topHike.forecast)}</p>
                </div>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Unified Compact Filter Toolbar */}
      <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] shadow-xs p-3 space-y-2.5">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search rice, chicken, onions, fish..."
              aria-label="Search food commodities"
              className="w-full min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex flex-1 sm:flex-initial rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border)]">
              {(
                [
                  ["all", "All"],
                  ["drop", "Dropping"],
                  ["rise", "Rising"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDirection(key)}
                  className={`flex-1 sm:flex-initial min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-all duration-200 ease-fluid active:scale-95 cursor-pointer ${
                    direction === key
                      ? "bg-[var(--bg-card)] text-[var(--ink)] shadow-xs"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort prices"
              className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs sm:text-sm font-medium text-[var(--ink)] shrink-0"
            >
              <option value="name">Name (A–Z)</option>
              <option value="name_desc">Name (Z–A)</option>
              <option value="price_asc">Lowest Price</option>
              <option value="price_desc">Highest Price</option>
              <option value="drop">Biggest Drop</option>
              <option value="rise">Biggest Hike</option>
            </select>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 md:flex-wrap">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            const palette = getCategoryPalette(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                style={
                  active && cat !== "All"
                    ? { backgroundColor: palette.bg, color: palette.fg, borderColor: `${palette.fg}45` }
                    : undefined
                }
                className={`min-h-[36px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all duration-200 ease-fluid active:scale-95 shrink-0 cursor-pointer border ${
                  active
                    ? cat === "All"
                      ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                      : "shadow-xs"
                    : "bg-[var(--bg-surface)] border-[var(--border)] text-[var(--ink)] hover:border-[var(--brand)]/40"
                }`}
              >
                <CategoryIcon category={cat} />
                <span>{cat}</span>
                <span
                  className={`text-[11px] tabular-nums ${
                    active && cat === "All" ? "text-white/80" : "opacity-70"
                  }`}
                >
                  {categoryCounts[cat] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* Range-bar Legend & Kg Step Control */}
        <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2.5 text-[11px] text-[var(--muted)]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-[var(--ink)]">Price bar guide:</span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1 h-2.5 rounded-full bg-[var(--ink)]/65 inline-block" aria-hidden="true" />
              Now
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--brand)] border border-white shadow-xs inline-block" aria-hidden="true" />
              Forecast
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-4 h-1.5 rounded-full bg-[var(--brand)]/30 inline-block" aria-hidden="true" />
              Expected low–high
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <span className="font-semibold text-[var(--ink)]">Qty step:</span>
            <div className="inline-flex rounded-lg bg-[var(--bg-subtle)] p-0.5 border border-[var(--border)]">
              {KG_STEPS.map((s) => {
                const active = kgStep === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onChangeKgStep(s)}
                    className={`min-h-[26px] px-2 rounded-md text-[11px] font-semibold tabular-nums transition-all duration-150 cursor-pointer ${
                      active
                        ? "bg-[var(--bg-card)] text-[var(--brand)] shadow-xs"
                        : "text-[var(--muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {s} kg
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Commodity Price Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-10 text-center space-y-3">
          <p className="text-sm text-[var(--muted)]">
            No items match your current filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategory("All");
              setDirection("all");
            }}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] text-xs font-semibold hover:bg-[var(--brand)]/15 cursor-pointer"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((item) => {
            const qty = basketTickers[item.ticker] ?? 0;
            const inBasket = qty > 0;
            const isUp = item.delta > 0;
            const isDown = item.delta < 0;
            const step = item.unit === "piece" ? 1 : kgStep;

            const meterMin = Math.min(item.low, item.latest);
            const meterMax = Math.max(item.high, item.latest);
            const meterSpan = Math.max(meterMax - meterMin, 0.01);
            const latestPct = ((item.latest - meterMin) / meterSpan) * 100;
            const forecastPct = ((item.forecast - meterMin) / meterSpan) * 100;
            const bandLeft = ((item.low - meterMin) / meterSpan) * 100;
            const bandWidth = Math.max(((item.high - item.low) / meterSpan) * 100, 4);

            return (
              <article
                key={item.ticker}
                className={`rounded-2xl bg-[var(--bg-card)] border shadow-xs hover:shadow-md hover:-translate-y-0.5 p-4 flex flex-col justify-between gap-3 transition-all duration-250 ease-fluid ${
                  inBasket
                    ? "border-[var(--brand)]/45 ring-1 ring-[var(--brand)]/10"
                    : "border-[var(--border)] hover:border-[var(--brand)]/35"
                }`}
              >
                {/* Header */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenTrend(item.ticker)}
                    className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
                  >
                    <span className="shrink-0 inline-flex transition-transform duration-200 ease-fluid group-hover:scale-105">
                      <CommodityIcon ticker={item.ticker} category={item.category} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-bold text-[var(--ink)] group-hover:text-[var(--brand)] leading-snug truncate transition-colors">
                        {item.name}
                      </h2>
                      <p className="text-xs text-[var(--muted)]">per {item.unit}</p>
                    </div>
                  </button>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums shrink-0 ${
                      isUp
                        ? "bg-[var(--up-soft)] text-[var(--up)]"
                        : isDown
                          ? "bg-[var(--down-soft)] text-[var(--down)]"
                          : "bg-[var(--bg-subtle)] text-[var(--muted)]"
                    }`}
                  >
                    {isUp ? (
                      <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : isDown ? (
                      <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {formatSignedPct(item.pct_change)}
                  </span>
                </div>

                {/* Price + Clean Range Bar */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                      {formatPhp(item.forecast)}
                    </p>
                    <p className="text-xs text-[var(--muted)] tabular-nums">
                      now {formatPhp(item.latest)}
                      {item.delta !== 0 ? ` (${formatSignedPhp(item.delta)})` : ""}
                    </p>
                  </div>

                  <div
                    className="space-y-1"
                    title="Dark tick = current price, green dot = next-month forecast, shaded bar = expected low–high range"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
                      <span>Expected range</span>
                    </div>
                    <div
                      className="relative h-1.5 rounded-full bg-[var(--bg-subtle)]"
                      aria-hidden="true"
                    >
                      <div
                        className="absolute top-0 bottom-0 rounded-full bg-[var(--brand)]/25 transition-all duration-500 ease-fluid"
                        style={{ left: `${bandLeft}%`, width: `${bandWidth}%` }}
                      />
                      <span
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-1 h-2.5 rounded-full bg-[var(--ink)]/65 transition-all duration-500 ease-fluid"
                        style={{ left: `${latestPct}%` }}
                      />
                      <span
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--brand)] border-2 border-white shadow-xs transition-all duration-500 ease-fluid"
                        style={{ left: `${forecastPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--muted)] tabular-nums">
                      <span>{formatPhp(item.low)}</span>
                      <span>{formatPhp(item.high)}</span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-2.5 border-t border-[var(--border)]">
                  {inBasket ? (
                    <>
                      <div className="flex-1 min-h-[42px] inline-flex items-center justify-between rounded-xl border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQty(item.ticker, Math.max(0, Number((qty - step).toFixed(2))))
                          }
                          aria-label={
                            qty <= step
                              ? `Remove ${item.name} from basket`
                              : `Decrease quantity of ${item.name} by ${step} ${item.unit}`
                          }
                          title={qty <= step ? "Removes item (with Undo)" : `Subtract ${step} ${item.unit}`}
                          className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-[var(--brand)] hover:bg-white/60 transition-all duration-150 ease-fluid active:scale-[0.96] cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="text-xs font-bold text-[var(--brand)] tabular-nums px-1">
                          {qty} {item.unit === "piece" ? (qty === 1 ? "pc" : "pcs") : item.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.ticker, Number((qty + step).toFixed(2)))}
                          aria-label={`Increase quantity of ${item.name}`}
                          className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-[var(--brand)] hover:bg-white/60 transition-all duration-150 ease-fluid active:scale-[0.96] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.ticker)}
                        aria-label={`Remove ${item.name} from basket`}
                        title="Remove from basket"
                        className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--muted)] hover:bg-[var(--up-soft)] hover:text-[var(--up)] hover:border-[var(--up)]/35 transition-all duration-150 ease-fluid active:scale-[0.96] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onToggleBasket(item)}
                      className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--brand)] text-white text-xs sm:text-sm font-semibold hover:bg-[var(--brand-hover)] transition-all duration-150 ease-fluid active:scale-[0.96] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" /> Add to Basket
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenTrend(item.ticker)}
                    aria-label={`View 24-month trend and price simulator for ${item.name}`}
                    title="24-Month Trend & Price Simulator"
                    className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--ink)] hover:bg-[var(--bg-subtle)] transition-all duration-150 ease-fluid active:scale-[0.96] cursor-pointer"
                  >
                    <LineChart className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
