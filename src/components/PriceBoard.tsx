"use client";

import { useMemo, useState } from "react";
import {
  Check,
  LineChart,
  Minus,
  Plus,
  Search,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { formatPhp, formatSignedPct } from "@/lib/api";
import type { PriceItem, PricesResponse } from "@/lib/types";

const CATEGORIES = [
  "All",
  "Grains",
  "Meat & Poultry",
  "Fish & Seafood",
  "Vegetables",
  "Fruits & Staples",
];

type SortKey = "name" | "rise" | "drop" | "price_desc";

interface PriceBoardProps {
  data: PricesResponse;
  basketTickers: Record<string, number>;
  onToggleBasket: (item: PriceItem) => void;
  onOpenTrend: (ticker: string) => void;
}

export function PriceBoard({
  data,
  basketTickers,
  onToggleBasket,
  onOpenTrend,
}: PriceBoardProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [sortBy, setSortBy] = useState<SortKey>("name");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = data.items.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (needle && !item.name.toLowerCase().includes(needle) && !item.category.toLowerCase().includes(needle)) {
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
  }, [data.items, query, category, sortBy]);

  return (
    <div className="space-y-4">
      {/* Quick Market Outlook Strip */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="rounded-xl bg-[var(--bg-card)] border border-[var(--border)] p-3 sm:p-4">
          <p className="text-xs text-[var(--muted)]">Tracked Items</p>
          <p className="text-xl sm:text-2xl font-bold tabular-nums">{data.summary.count}</p>
        </div>
        <div className="rounded-xl bg-[var(--up-soft)] border border-[var(--up)]/15 p-3 sm:p-4">
          <p className="text-xs font-medium text-[var(--up)] inline-flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" /> Expected Up
          </p>
          <p className="text-xl sm:text-2xl font-bold text-[var(--up)] tabular-nums">
            {data.summary.increases}
          </p>
        </div>
        <div className="rounded-xl bg-[var(--down-soft)] border border-[var(--down)]/15 p-3 sm:p-4">
          <p className="text-xs font-medium text-[var(--down)] inline-flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5" /> Expected Down
          </p>
          <p className="text-xl sm:text-2xl font-bold text-[var(--down)] tabular-nums">
            {data.summary.decreases}
          </p>
        </div>
      </div>

      {/* Search & Sort */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search rice, chicken, onions, fish..."
            aria-label="Search food commodities"
            className="w-full min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--bg-card)] pl-10 pr-4 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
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

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[40px] px-3.5 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                active
                  ? "bg-[var(--brand)] text-white"
                  : "bg-[var(--bg-card)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Commodity Price Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-8 text-center text-sm text-[var(--muted)]">
          No items match your search. Try clearing the search or choosing another category.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((item) => {
            const inBasket = (basketTickers[item.ticker] ?? 0) > 0;
            const isUp = item.delta > 0;
            const isDown = item.delta < 0;

            return (
              <article
                key={item.ticker}
                className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--brand)]/40 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                      {item.category}
                    </span>
                    <h3 className="text-base font-bold text-[var(--ink)] leading-snug">
                      {item.name}
                    </h3>
                    <p className="text-xs text-[var(--muted)]">per {item.unit}</p>
                  </div>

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

                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-2xl font-extrabold text-[var(--ink)] tabular-nums">
                      {formatPhp(item.forecast)}
                    </p>
                    <p className="text-xs text-[var(--muted)] tabular-nums">
                      now {formatPhp(item.latest)}
                    </p>
                  </div>
                  <p className="text-xs text-[var(--muted)] tabular-nums mt-0.5">
                    Expected range: {formatPhp(item.low)} – {formatPhp(item.high)}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-1 border-t border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => onToggleBasket(item)}
                    className={`flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      inBasket
                        ? "bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand)]/25"
                        : "bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)]"
                    }`}
                  >
                    {inBasket ? (
                      <>
                        <Check className="w-4 h-4" /> In Basket
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" /> Add to Basket
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenTrend(item.ticker)}
                    aria-label={`View 24-month trend for ${item.name}`}
                    className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                  >
                    <LineChart className="w-4 h-4" />
                    <span className="hidden sm:inline">Trend</span>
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
