"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  LineChart,
  Minus,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatPhp, formatSignedPct, formatSignedPhp } from "@/lib/api";
import type { PriceItem, PricesResponse } from "@/lib/types";
import { CategoryIcon, CommodityIcon } from "./Icons";

const CATEGORIES = [
  "All",
  "Grains",
  "Meat & Poultry",
  "Fish & Seafood",
  "Vegetables",
  "Fruits & Staples",
];

type SortKey = "name" | "rise" | "drop" | "price_desc";
type DirectionFilter = "all" | "drop" | "rise";

interface PriceBoardProps {
  data: PricesResponse;
  basketTickers: Record<string, number>;
  onToggleBasket: (item: PriceItem) => void;
  onUpdateQty: (ticker: string, qty: number) => void;
  onRemoveItem: (ticker: string) => void;
  onQuickBudget: (amount: number) => void;
  onOpenTrend: (ticker: string) => void;
}

export function PriceBoard({
  data,
  basketTickers,
  onToggleBasket,
  onUpdateQty,
  onRemoveItem,
  onQuickBudget,
  onOpenTrend,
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
      if (sortBy === "rise") return b.pct_change - a.pct_change;
      if (sortBy === "drop") return a.pct_change - b.pct_change;
      if (sortBy === "price_desc") return b.forecast - a.forecast;
      return a.name.localeCompare(b.name);
    });
    return sorted;
  }, [data.items, query, category, direction, sortBy]);

  return (
    <div className="space-y-5">
      {/* Palengke Market Snapshot Hero */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {data.forecast_label} Outlook · {data.market.region}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink)]">
              {data.market.name} Wet Market
            </h2>
            <p className="text-xs sm:text-sm text-[var(--muted)]">
              Compared against {data.latest_label} closing prices.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onQuickBudget(500)}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--brand)] text-white text-xs sm:text-sm font-semibold hover:bg-[var(--brand-hover)] active:opacity-90 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Wallet className="w-4 h-4" aria-hidden="true" />
              Worth of ₱500
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onQuickBudget(1000)}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand)]/20 text-xs sm:text-sm font-semibold hover:bg-[var(--brand)]/15 active:opacity-90 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Wallet className="w-4 h-4" aria-hidden="true" />
              Worth of ₱1,000
            </button>
          </div>
        </div>

        {/* Counters + Top Movers */}
        <div className="grid grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
          <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-3">
            <p className="text-[11px] font-medium text-[var(--muted)]">Tracked</p>
            <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-[var(--ink)]">
              {data.summary.count}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--up-soft)] border border-[var(--up)]/15 p-3">
            <p className="text-[11px] font-semibold text-[var(--up)] inline-flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" /> Up
            </p>
            <p className="text-xl sm:text-2xl font-extrabold text-[var(--up)] tabular-nums">
              {data.summary.increases}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--down-soft)] border border-[var(--down)]/15 p-3">
            <p className="text-[11px] font-semibold text-[var(--down)] inline-flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" /> Down
            </p>
            <p className="text-xl sm:text-2xl font-extrabold text-[var(--down)] tabular-nums">
              {data.summary.decreases}
            </p>
          </div>

          {topDrop && (
            <button
              type="button"
              onClick={() => onOpenTrend(topDrop.ticker)}
              className="col-span-3 sm:col-span-1 rounded-xl bg-[var(--down-soft)]/70 border border-[var(--down)]/20 p-3 text-left hover:border-[var(--down)]/40 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-semibold text-[var(--down)]">
                Best Value Drop
              </p>
              <p className="text-sm font-bold text-[var(--ink)] truncate">
                {topDrop.name}
              </p>
              <p className="text-xs font-bold text-[var(--down)] tabular-nums">
                {formatSignedPct(topDrop.pct_change)} · {formatPhp(topDrop.forecast)}
              </p>
            </button>
          )}

          {topHike && (
            <button
              type="button"
              onClick={() => onOpenTrend(topHike.ticker)}
              className="col-span-3 sm:col-span-2 lg:col-span-1 rounded-xl bg-[var(--up-soft)]/70 border border-[var(--up)]/20 p-3 text-left hover:border-[var(--up)]/40 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-semibold text-[var(--up)]">
                Watch Out Hike
              </p>
              <p className="text-sm font-bold text-[var(--ink)] truncate">
                {topHike.name}
              </p>
              <p className="text-xs font-bold text-[var(--up)] tabular-nums">
                {formatSignedPct(topHike.pct_change)} · {formatPhp(topHike.forecast)}
              </p>
            </button>
          )}
        </div>
      </section>

      {/* Search, Direction Filter & Sort */}
      <div className="flex flex-col md:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search rice, chicken, onions, fish..."
            aria-label="Search food commodities"
            className="w-full min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--bg-card)] pl-10 pr-4 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
        </div>
        <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border)] self-start md:self-auto">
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
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                direction === key
                  ? "bg-[var(--bg-card)] text-[var(--ink)] shadow-sm"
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
          className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-3.5 text-sm font-medium text-[var(--ink)]"
        >
          <option value="name">Sort: Name (A–Z)</option>
          <option value="rise">Sort: Biggest Increase</option>
          <option value="drop">Sort: Biggest Drop</option>
          <option value="price_desc">Sort: Highest Price</option>
        </select>
      </div>

      {/* Category Filter Pills with Icons */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap">
        {CATEGORIES.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[40px] px-3.5 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                active
                  ? "bg-[var(--brand)] text-white"
                  : "bg-[var(--bg-card)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--brand)]/40"
              }`}
            >
              <CategoryIcon category={cat} />
              <span>{cat}</span>
              <span
                className={`text-[11px] tabular-nums ${
                  active ? "text-white/80" : "text-[var(--muted)]"
                }`}
              >
                {categoryCounts[cat] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Commodity Price Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-8 text-center space-y-3">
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((item) => {
            const qty = basketTickers[item.ticker] ?? 0;
            const inBasket = qty > 0;
            const isUp = item.delta > 0;
            const isDown = item.delta < 0;
            const step = item.unit === "piece" ? 1 : 0.5;

            // Mini range meter math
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
                className={`rounded-2xl bg-[var(--bg-card)] border p-4 flex flex-col justify-between gap-3.5 transition-colors ${
                  inBasket
                    ? "border-[var(--brand)]/45 ring-1 ring-[var(--brand)]/10"
                    : "border-[var(--border)] hover:border-[var(--brand)]/35"
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenTrend(item.ticker)}
                    className="flex items-start gap-3 min-w-0 text-left group cursor-pointer"
                  >
                    <CommodityIcon ticker={item.ticker} category={item.category} />
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)] block">
                        {item.category}
                      </span>
                      <h3 className="text-base font-bold text-[var(--ink)] group-hover:text-[var(--brand)] leading-snug transition-colors">
                        {item.name}
                      </h3>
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

                {/* Price + Mini Range Meter */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                      {formatPhp(item.forecast)}
                    </p>
                    <p className="text-xs text-[var(--muted)] tabular-nums">
                      now {formatPhp(item.latest)}
                      {item.delta !== 0 ? ` (${formatSignedPhp(item.delta)})` : " (same)"}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <div className="relative h-2 rounded-full bg-[var(--bg-subtle)] overflow-visible" aria-hidden="true">
                      <div
                        className="absolute top-0 bottom-0 rounded-full bg-[var(--brand)]/25"
                        style={{ left: `${bandLeft}%`, width: `${bandWidth}%` }}
                      />
                      <span
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-1 h-3 rounded-full bg-[var(--ink)]/70"
                        style={{ left: `${latestPct}%` }}
                      />
                      <span
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[var(--brand)] border-2 border-white shadow-sm"
                        style={{ left: `${forecastPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[var(--muted)] tabular-nums">
                      Range: {formatPhp(item.low)} – {formatPhp(item.high)}
                    </p>
                  </div>
                </div>

                {/* Card Actions: Inline Stepper + Remove OR Add Button + Trend */}
                <div className="flex items-center gap-2 pt-2 border-t border-[var(--border)]">
                  {inBasket ? (
                    <>
                      <div className="flex-1 min-h-[44px] inline-flex items-center justify-between rounded-xl border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQty(item.ticker, Math.max(0, Number((qty - step).toFixed(2))))
                          }
                          aria-label={`Decrease quantity of ${item.name}`}
                          className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg text-[var(--brand)] hover:bg-white/60 active:opacity-80 cursor-pointer"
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
                          className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg text-[var(--brand)] hover:bg-white/60 active:opacity-80 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.ticker)}
                        aria-label={`Remove ${item.name} from basket`}
                        title="Remove from basket"
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--muted)] hover:bg-[var(--up-soft)] hover:text-[var(--up)] hover:border-[var(--up)]/35 active:opacity-90 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onToggleBasket(item)}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--brand)] text-white text-xs sm:text-sm font-semibold hover:bg-[var(--brand-hover)] active:opacity-90 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" /> Add to Basket
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenTrend(item.ticker)}
                    aria-label={`View 24-month trend for ${item.name}`}
                    title="24-Month Trend"
                    className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--bg-subtle)] active:opacity-90 transition-colors cursor-pointer"
                  >
                    <LineChart className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden xl:inline">Trend</span>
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
