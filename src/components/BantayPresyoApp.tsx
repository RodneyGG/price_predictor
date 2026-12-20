"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Loader2,
  MapPin,
  ShoppingBasket,
  Store,
  Tag,
} from "lucide-react";
import { fetchMarkets, fetchPrices } from "@/lib/api";
import type { Market, PriceItem, PricesResponse } from "@/lib/types";
import { BasketBudget } from "./BasketBudget";
import { HistoryModal } from "./HistoryModal";
import { ModelAccuracy } from "./ModelAccuracy";
import { PriceBoard } from "./PriceBoard";

type AppTab = "board" | "basket" | "accuracy";

const DEFAULT_BASKET: Record<string, number> = {
  rice: 10,
  eggs: 12,
  meat_chicken_whole: 1,
  onions: 0.5,
};

export function BantayPresyoApp() {
  const [tab, setTab] = useState<AppTab>("board");
  const [markets, setMarkets] = useState<Market[]>([]);
  const [selectedMarketId, setSelectedMarketId] = useState<string>("");
  const [prices, setPrices] = useState<PricesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [basket, setBasket] = useState<Record<string, number>>(DEFAULT_BASKET);
  const [trendTicker, setTrendTicker] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchMarkets()
      .then((res) => {
        if (!active) return;
        setMarkets(res.markets);
        setSelectedMarketId(res.default_market_id);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not connect to Bantay Presyo API.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedMarketId) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchPrices(selectedMarketId)
      .then((res) => {
        if (active) setPrices(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load prices.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedMarketId]);

  const basketCount = useMemo(
    () => Object.values(basket).filter((qty) => qty > 0).length,
    [basket],
  );

  const handleToggleBasket = (item: PriceItem) => {
    setBasket((prev) => {
      const next = { ...prev };
      if ((next[item.ticker] ?? 0) > 0) {
        delete next[item.ticker];
      } else {
        next[item.ticker] = item.default_qty;
      }
      return next;
    });
  };

  const handleUpdateQty = (ticker: string, qty: number) => {
    setBasket((prev) => {
      const next = { ...prev };
      if (qty <= 0) {
        delete next[ticker];
      } else {
        next[ticker] = qty;
      }
      return next;
    });
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[var(--bg-surface)]/95 backdrop-blur border-b border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--brand)] text-white flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[var(--ink)] leading-tight">
                  Bantay Presyo
                </h1>
                <p className="text-xs text-[var(--muted)]">
                  PH wet-market price forecast & peso-budget guide
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {markets.length > 0 && (
                <label className="relative inline-flex items-center flex-1 sm:flex-initial">
                  <MapPin className="w-4 h-4 text-[var(--brand)] absolute left-3 pointer-events-none" />
                  <span className="sr-only">Choose wet market</span>
                  <select
                    value={selectedMarketId}
                    onChange={(e) => setSelectedMarketId(e.target.value)}
                    className="w-full sm:w-56 min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--bg-card)] pl-9 pr-3 text-sm font-semibold text-[var(--ink)]"
                  >
                    {markets.map((m) => (
                      <option key={m.geo_id} value={m.geo_id}>
                        {m.name} ({m.region})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {prices && (
                <span className="inline-flex items-center min-h-[44px] px-3.5 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] text-xs sm:text-sm font-bold whitespace-nowrap">
                  {prices.forecast_label}
                </span>
              )}
            </div>
          </div>

          {/* Primary Navigation Tabs */}
          <nav aria-label="Main sections" className="flex gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setTab("board")}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                tab === "board"
                  ? "bg-[var(--brand)] text-white"
                  : "text-[var(--muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]"
              }`}
            >
              <Tag className="w-4 h-4" /> Price Board
            </button>
            <button
              type="button"
              onClick={() => setTab("basket")}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                tab === "basket"
                  ? "bg-[var(--brand)] text-white"
                  : "text-[var(--muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]"
              }`}
            >
              <ShoppingBasket className="w-4 h-4" />
              Basket & Budget
              {basketCount > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                    tab === "basket" ? "bg-white/20 text-white" : "bg-[var(--brand-soft)] text-[var(--brand)]"
                  }`}
                >
                  {basketCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab("accuracy")}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                tab === "accuracy"
                  ? "bg-[var(--brand)] text-white"
                  : "text-[var(--muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]"
              }`}
            >
              <BarChart3 className="w-4 h-4" /> Model Accuracy
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6">
        {error && (
          <div className="rounded-2xl bg-[var(--up-soft)] border border-[var(--up)]/20 text-[var(--up)] p-4 mb-5 text-sm font-medium">
            {error}
          </div>
        )}

        {tab === "accuracy" ? (
          <ModelAccuracy />
        ) : loading && !prices ? (
          <div className="flex items-center justify-center gap-2 py-20 text-[var(--muted)]">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading wet-market prices...</span>
          </div>
        ) : prices ? (
          tab === "board" ? (
            <PriceBoard
              data={prices}
              basketTickers={basket}
              onToggleBasket={handleToggleBasket}
              onOpenTrend={(t) => setTrendTicker(t)}
            />
          ) : (
            <BasketBudget
              marketId={selectedMarketId}
              itemsCatalog={prices.items}
              basket={basket}
              onUpdateQty={handleUpdateQty}
              onRemoveItem={(t) => handleUpdateQty(t, 0)}
              onClearBasket={() => setBasket({})}
            />
          )
        ) : null}
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border)] bg-[var(--bg-card)]/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 text-xs text-[var(--muted)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            Bantay Presyo · Group 7 Pamso ML Project · Data: World Bank PHL_2021_RTFP_v02_M
          </span>
          <span>Estimates are guidance only and may differ from stall-level prices.</span>
        </div>
      </footer>

      {selectedMarketId && (
        <HistoryModal
          marketId={selectedMarketId}
          ticker={trendTicker}
          onClose={() => setTrendTicker(null)}
        />
      )}
    </div>
  );
}
