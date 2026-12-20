"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ShoppingBasket,
  Tag,
} from "lucide-react";
import { fetchMarkets, fetchPrices, formatPhp, formatSignedPhp } from "@/lib/api";
import type { Market, PriceItem, PricesResponse } from "@/lib/types";
import { BasketBudget } from "./BasketBudget";
import { HistoryModal } from "./HistoryModal";
import { BantayPresyoLogo } from "./Icons";
import { MarketPicker } from "./MarketPicker";
import { ModelAccuracy } from "./ModelAccuracy";
import { PriceBoard } from "./PriceBoard";

type AppTab = "board" | "basket" | "accuracy";

const MARKET_STORAGE_KEY = "bp_market_id";
const BASKET_STORAGE_KEY = "bp_basket_v1";

const DEFAULT_BASKET: Record<string, number> = {
  rice: 10,
  eggs: 12,
  meat_chicken_whole: 1,
  onions: 0.5,
};

function PriceBoardSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <div className="h-44 rounded-2xl skeleton-shimmer" />
      <div className="flex gap-2.5">
        <div className="flex-1 h-11 rounded-xl skeleton-shimmer" />
        <div className="w-40 h-11 rounded-xl skeleton-shimmer" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-48 rounded-2xl skeleton-shimmer" />
        ))}
      </div>
    </div>
  );
}

export function BantayPresyoApp() {
  const [tab, setTab] = useState<AppTab>("board");
  const [basketSubTab, setBasketSubTab] = useState<"budget" | "basket">("budget");
  const [quickBudget, setQuickBudget] = useState<number>(1000);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [selectedMarketId, setSelectedMarketId] = useState<string>("");
  const [prices, setPrices] = useState<PricesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [basket, setBasket] = useState<Record<string, number>>(DEFAULT_BASKET);
  const [basketHydrated, setBasketHydrated] = useState(false);
  const [trendTicker, setTrendTicker] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  // Hydrate basket from localStorage
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(BASKET_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const clean: Record<string, number> = {};
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === "number" && Number.isFinite(v) && v > 0) {
              clean[k] = v;
            }
          }
          setBasket(clean);
        }
      }
    } catch {
      // ignore localStorage errors
    } finally {
      setBasketHydrated(true);
    }
  }, []);

  // Persist basket
  useEffect(() => {
    if (!basketHydrated) return;
    try {
      window.localStorage.setItem(BASKET_STORAGE_KEY, JSON.stringify(basket));
    } catch {
      // ignore quota/private-mode errors
    }
  }, [basket, basketHydrated]);

  // Load markets and restore saved market if valid
  useEffect(() => {
    let active = true;
    fetchMarkets()
      .then((res) => {
        if (!active) return;
        setMarkets(res.markets);
        let initial = res.default_market_id;
        try {
          const savedMarket = window.localStorage.getItem(MARKET_STORAGE_KEY);
          if (savedMarket && res.markets.some((m) => m.geo_id === savedMarket)) {
            initial = savedMarket;
          }
        } catch {
          // ignore
        }
        setSelectedMarketId(initial);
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

  // Persist market selection
  useEffect(() => {
    if (!selectedMarketId) return;
    try {
      window.localStorage.setItem(MARKET_STORAGE_KEY, selectedMarketId);
    } catch {
      // ignore
    }
  }, [selectedMarketId]);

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

  const basketSummary = useMemo(() => {
    const entries = Object.entries(basket).filter(([, qty]) => qty > 0);
    if (!prices || entries.length === 0) {
      return { count: entries.length, forecastTotal: 0, diffPhp: 0 };
    }
    let forecastTotal = 0;
    let latestTotal = 0;
    for (const [ticker, qty] of entries) {
      const item = prices.items.find((i) => i.ticker === ticker);
      if (!item) continue;
      forecastTotal += item.forecast * qty;
      latestTotal += item.latest * qty;
    }
    return {
      count: entries.length,
      forecastTotal,
      diffPhp: forecastTotal - latestTotal,
    };
  }, [basket, prices]);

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

  const handleQuickBudget = (amount: number) => {
    setQuickBudget(amount);
    setBasketSubTab("budget");
    setTab("basket");
  };

  const handleLoadSuggested = (items: Record<string, number>) => {
    setBasket(items);
    setBasketSubTab("basket");
    showToast("Suggested basket loaded into My Basket");
  };

  const handleResetSample = () => {
    setBasket(DEFAULT_BASKET);
    showToast("Reset to Bulacan sample basket");
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 bg-[var(--bg-surface)]/95 backdrop-blur border-b border-[var(--border)] shadow-[0_1px_2px_rgba(22,35,31,0.05)]">
        <div className="h-1 w-full bg-gradient-to-r from-[#0F6E56] via-[#1B8A6B] to-[#F2B84B]" aria-hidden="true" />
        {/* Subtle loading bar while switching markets */}
        {loading && prices && (
          <div className="h-0.5 w-full bg-[var(--brand-soft)] overflow-hidden" aria-hidden="true">
            <div className="h-full w-1/3 bg-[var(--brand)] animate-pulse rounded-full" />
          </div>
        )}

        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-3">
              <BantayPresyoLogo className="w-10 h-10 shrink-0" />
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[var(--ink)] leading-tight">
                  Bantay Presyo
                </h1>
                <p className="text-xs text-[var(--muted)]">
                  PH wet-market price forecast & peso-budget guide
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {markets.length > 0 && (
                <MarketPicker
                  markets={markets}
                  selectedMarketId={selectedMarketId}
                  onSelect={(id) => setSelectedMarketId(id)}
                />
              )}
              {prices && (
                <span className="hidden md:inline-flex items-center min-h-[44px] px-3.5 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] text-xs sm:text-sm font-bold whitespace-nowrap">
                  {prices.forecast_label}
                </span>
              )}
            </div>
          </div>

          {/* Desktop/Tablet Navigation Tabs */}
          <nav aria-label="Main sections" className="hidden sm:flex gap-1.5">
            <button
              type="button"
              onClick={() => setTab("board")}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                tab === "board"
                  ? "bg-[var(--brand)] text-white"
                  : "text-[var(--muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]"
              }`}
            >
              <Tag className="w-4 h-4" aria-hidden="true" /> Price Board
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
              <ShoppingBasket className="w-4 h-4" aria-hidden="true" />
              Basket & Budget
              {basketSummary.count > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                    tab === "basket" ? "bg-white/20 text-white" : "bg-[var(--brand-soft)] text-[var(--brand)]"
                  }`}
                >
                  {basketSummary.count}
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
              <BarChart3 className="w-4 h-4" aria-hidden="true" /> Model Accuracy
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-36 sm:pb-24">
        {error && (
          <div className="rounded-2xl bg-[var(--up-soft)] border border-[var(--up)]/20 text-[var(--up)] p-4 mb-5 text-sm font-medium">
            {error}
          </div>
        )}

        {tab === "accuracy" ? (
          <ModelAccuracy />
        ) : loading && !prices ? (
          <PriceBoardSkeleton />
        ) : prices ? (
          tab === "board" ? (
            <PriceBoard
              data={prices}
              basketTickers={basket}
              onToggleBasket={handleToggleBasket}
              onUpdateQty={handleUpdateQty}
              onQuickBudget={handleQuickBudget}
              onOpenTrend={(t) => setTrendTicker(t)}
            />
          ) : (
            <BasketBudget
              marketId={selectedMarketId}
              itemsCatalog={prices.items}
              basket={basket}
              initialBudget={quickBudget}
              initialSubTab={basketSubTab}
              onUpdateQty={handleUpdateQty}
              onRemoveItem={(t) => handleUpdateQty(t, 0)}
              onClearBasket={() => setBasket({})}
              onLoadSuggested={handleLoadSuggested}
              onResetSample={handleResetSample}
              onNotify={showToast}
              onJumpToBoard={() => setTab("board")}
            />
          )
        ) : null}
      </main>

      {/* Floating Basket Summary Bar (Price Board only) */}
      {tab === "board" && prices && basketSummary.count > 0 && (
        <div className="fixed left-4 right-4 bottom-20 sm:bottom-5 z-20 max-w-xl mx-auto">
          <button
            type="button"
            onClick={() => {
              setBasketSubTab("basket");
              setTab("basket");
            }}
            className="w-full min-h-[54px] rounded-2xl bg-[var(--ink)] text-white px-4 py-2.5 shadow-lg flex items-center justify-between gap-3 hover:bg-[#1e312b] active:opacity-95 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0 text-left">
              <span className="w-8 h-8 rounded-xl bg-[var(--brand)] text-white font-bold text-xs tabular-nums inline-flex items-center justify-center shrink-0">
                {basketSummary.count}
              </span>
              <div className="min-w-0">
                <p className="text-xs text-white/75 leading-tight">Estimated basket</p>
                <p className="text-sm font-extrabold tabular-nums leading-tight truncate">
                  {formatPhp(basketSummary.forecastTotal)}{" "}
                  <span className="font-medium text-white/75">
                    ({formatSignedPhp(basketSummary.diffPhp)})
                  </span>
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[var(--accent)] shrink-0">
              View Basket <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </span>
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[var(--ink)] text-white px-4 py-2 text-xs sm:text-sm font-semibold shadow-lg inline-flex items-center gap-2 whitespace-nowrap"
        >
          <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
          {toast}
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-[var(--border)] bg-[var(--bg-card)]/60 mb-16 sm:mb-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 text-xs text-[var(--muted)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            Bantay Presyo · Group 7 Pamso ML Project · Data: World Bank PHL_2021_RTFP_v02_M
          </span>
          <span>Estimates are guidance only and may differ from stall-level prices.</span>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 sm:hidden bg-[var(--bg-card)]/95 backdrop-blur border-t border-[var(--border)] pb-safe"
      >
        <div className="grid grid-cols-3">
          <button
            type="button"
            onClick={() => setTab("board")}
            className={`min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              tab === "board" ? "text-[var(--brand)]" : "text-[var(--muted)]"
            }`}
          >
            <Tag className="w-5 h-5" aria-hidden="true" />
            <span>Prices</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("basket")}
            className={`relative min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              tab === "basket" ? "text-[var(--brand)]" : "text-[var(--muted)]"
            }`}
          >
            <span className="relative">
              <ShoppingBasket className="w-5 h-5" aria-hidden="true" />
              {basketSummary.count > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--brand)] text-white text-[10px] font-bold tabular-nums inline-flex items-center justify-center">
                  {basketSummary.count}
                </span>
              )}
            </span>
            <span>Budget & Basket</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("accuracy")}
            className={`min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              tab === "accuracy" ? "text-[var(--brand)]" : "text-[var(--muted)]"
            }`}
          >
            <BarChart3 className="w-5 h-5" aria-hidden="true" />
            <span>Accuracy</span>
          </button>
        </div>
      </nav>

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
