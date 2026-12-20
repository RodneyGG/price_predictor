"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ShoppingBasket,
  Tag,
  Wallet,
} from "lucide-react";
import { fetchMarkets, fetchPrices, formatPhp } from "@/lib/api";
import type { Market, PriceItem, PricesResponse } from "@/lib/types";
import { BasketBudget } from "./BasketBudget";
import { BasketDrawer } from "./BasketDrawer";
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [selectedMarketId, setSelectedMarketId] = useState<string>("");
  const [prices, setPrices] = useState<PricesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [basket, setBasket] = useState<Record<string, number>>(DEFAULT_BASKET);
  const [basketHydrated, setBasketHydrated] = useState(false);
  const [trendTicker, setTrendTicker] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => setToast(msg);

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
      // ignore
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
      return { count: entries.length, forecastTotal: 0 };
    }
    let forecastTotal = 0;
    for (const [ticker, qty] of entries) {
      const item = prices.items.find((i) => i.ticker === ticker);
      if (item) forecastTotal += item.forecast * qty;
    }
    return { count: entries.length, forecastTotal };
  }, [basket, prices]);

  const handleToggleBasket = (item: PriceItem) => {
    setBasket((prev) => {
      const next = { ...prev };
      if ((next[item.ticker] ?? 0) > 0) {
        delete next[item.ticker];
        showToast(`Removed ${item.name} from basket`);
      } else {
        next[item.ticker] = item.default_qty;
        showToast(`Added ${item.name} to basket`);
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

  const handleRemoveItem = (ticker: string) => {
    const itemName = prices?.items.find((i) => i.ticker === ticker)?.name ?? ticker;
    setBasket((prev) => {
      const next = { ...prev };
      delete next[ticker];
      return next;
    });
    showToast(`Removed ${itemName} from basket`);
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

  const navItems: { id: AppTab; label: string; mobileLabel: string; icon: typeof Tag }[] = [
    { id: "board", label: "Price Board", mobileLabel: "Prices", icon: Tag },
    { id: "basket", label: "Budget Worth", mobileLabel: "Budget", icon: Wallet },
    { id: "accuracy", label: "Accuracy", mobileLabel: "Accuracy", icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Clean Single-Row Sticky Navbar */}
      <header className="sticky top-0 z-30 bg-[var(--bg-surface)]/95 backdrop-blur border-b border-[var(--border)] shadow-[0_1px_2px_rgba(22,35,31,0.05)]">
        <div className="h-1 w-full bg-gradient-to-r from-[#0F6E56] via-[#1B8A6B] to-[#F2B84B]" aria-hidden="true" />
        {loading && prices && (
          <div className="h-0.5 w-full bg-[var(--brand-soft)] overflow-hidden" aria-hidden="true">
            <div className="h-full w-1/3 bg-[var(--brand)] animate-pulse rounded-full" />
          </div>
        )}

        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-auto py-2.5 lg:py-0 lg:h-[68px] flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 lg:gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setTab("board")}
            className="flex items-center gap-2.5 text-left shrink-0 cursor-pointer group"
          >
            <BantayPresyoLogo className="w-9 h-9 shrink-0" />
            <div className="leading-tight">
              <span className="block text-base sm:text-lg font-extrabold tracking-tight text-[var(--ink)] group-hover:text-[var(--brand)] transition-colors">
                Bantay Presyo
              </span>
              <span className="hidden sm:block text-[11px] text-[var(--muted)]">
                {prices ? `${prices.forecast_label} forecast` : "PH wet-market guide"}
              </span>
            </div>
          </button>

          {/* Desktop Center Segmented Nav */}
          <nav
            aria-label="Main sections"
            className="hidden md:inline-flex items-center rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border)] gap-0.5 shrink-0"
          >
            {navItems.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (id === "basket") setBasketSubTab("budget");
                    setTab(id);
                  }}
                  className={`min-h-[38px] px-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--bg-card)] text-[var(--brand)] shadow-xs"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Market Picker + Basket Trigger */}
          <div className="flex items-center gap-2 w-full sm:w-auto lg:justify-end">
            {markets.length > 0 && (
              <MarketPicker
                markets={markets}
                selectedMarketId={selectedMarketId}
                onSelect={(id) => setSelectedMarketId(id)}
              />
            )}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={`Open shopping basket (${basketSummary.count} items)`}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink)] hover:border-[var(--brand)]/50 hover:text-[var(--brand)] inline-flex items-center gap-2 text-sm font-bold transition-colors shrink-0 cursor-pointer"
            >
              <span className="relative inline-flex">
                <ShoppingBasket className="w-4 h-4" aria-hidden="true" />
                {basketSummary.count > 0 && (
                  <span className="absolute -top-2 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--brand)] text-white text-[10px] font-bold tabular-nums inline-flex items-center justify-center">
                    {basketSummary.count}
                  </span>
                )}
              </span>
              <span className="hidden xl:inline tabular-nums">
                {basketSummary.count > 0 ? formatPhp(basketSummary.forecastTotal) : "Basket"}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12">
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
              onRemoveItem={handleRemoveItem}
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
              onRemoveItem={handleRemoveItem}
              onClearBasket={() => setBasket({})}
              onLoadSuggested={handleLoadSuggested}
              onResetSample={handleResetSample}
              onNotify={showToast}
              onJumpToBoard={() => setTab("board")}
            />
          )
        ) : null}
      </main>

      {/* Right-Edge Pop-Up Basket Tab (Desktop & Tablet) */}
      {prices && !drawerOpen && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label={`Open basket tab (${basketSummary.count} items, ${formatPhp(basketSummary.forecastTotal)})`}
          className="hidden sm:flex fixed right-0 top-1/2 -translate-y-1/2 z-30 flex-col items-center gap-1.5 rounded-l-2xl bg-[var(--ink)] text-white px-3 py-3.5 shadow-xl border border-r-0 border-white/10 hover:bg-[var(--brand)] hover:pr-4 transition-all cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
          <span className="relative inline-flex">
            <ShoppingBasket className="w-5 h-5" aria-hidden="true" />
            {basketSummary.count > 0 && (
              <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent)] text-[var(--ink)] text-[10px] font-extrabold tabular-nums inline-flex items-center justify-center">
                {basketSummary.count}
              </span>
            )}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider">Basket</span>
          {basketSummary.count > 0 && (
            <span className="text-[11px] font-extrabold tabular-nums text-[var(--accent)] whitespace-nowrap">
              {formatPhp(basketSummary.forecastTotal)}
            </span>
          )}
        </button>
      )}

      {/* Mobile Right-Side Floating Basket Trigger */}
      {prices && !drawerOpen && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label={`Open basket (${basketSummary.count} items)`}
          className="sm:hidden fixed right-3 bottom-[76px] z-20 min-h-[46px] px-3.5 rounded-full bg-[var(--ink)] text-white shadow-lg inline-flex items-center gap-2 text-xs font-bold tabular-nums active:opacity-90 cursor-pointer"
        >
          <ShoppingBasket className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
          <span>{basketSummary.count}</span>
          {basketSummary.count > 0 && <span>· {formatPhp(basketSummary.forecastTotal)}</span>}
        </button>
      )}

      {/* Right Slide-Over Basket Drawer */}
      {prices && (
        <BasketDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          market={prices.market}
          forecastLabel={prices.forecast_label}
          latestLabel={prices.latest_label}
          itemsCatalog={prices.items}
          basket={basket}
          onUpdateQty={handleUpdateQty}
          onRemoveItem={handleRemoveItem}
          onClearBasket={() => setBasket({})}
          onResetSample={handleResetSample}
          onOpenBudget={() => {
            setBasketSubTab("budget");
            setTab("basket");
          }}
          onNotify={showToast}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] rounded-full bg-[var(--ink)] text-white px-4 py-2 text-xs sm:text-sm font-semibold shadow-lg inline-flex items-center gap-2 whitespace-nowrap"
        >
          <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
          {toast}
        </div>
      )}

      {/* Grounded 3-Column Footer */}
      <footer className="border-t border-[var(--border)] bg-[var(--bg-card)] mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-24 md:pb-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <BantayPresyoLogo className="w-7 h-7 shrink-0" />
                <span className="font-extrabold text-[var(--ink)]">Bantay Presyo</span>
              </div>
              <p className="text-xs text-[var(--muted)] leading-relaxed max-w-xs">
                Monthly Philippine wet-market food price forecasts to help you plan groceries and see what your peso budget is worth.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Navigate
              </h3>
              <ul className="space-y-1.5 text-xs text-[var(--muted)]">
                <li>
                  <button
                    type="button"
                    onClick={() => setTab("board")}
                    className="hover:text-[var(--brand)] cursor-pointer"
                  >
                    Price Board
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setBasketSubTab("budget");
                      setTab("basket");
                    }}
                    className="hover:text-[var(--brand)] cursor-pointer"
                  >
                    Budget Worth (₱)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    className="hover:text-[var(--brand)] cursor-pointer"
                  >
                    Open My Basket ({basketSummary.count})
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setTab("accuracy")}
                    className="hover:text-[var(--brand)] cursor-pointer"
                  >
                    Model Accuracy
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Data & Models
              </h3>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                World Bank Philippines RTFP (<span className="font-medium text-[var(--ink)]">PHL_2021_RTFP_v02_M</span>) · 109 markets · 32 food commodities. Powered by Linear Regression &amp; Decision Tree forecasts.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
            <span>© 2026 Bantay Presyo · Group 7 Pamso ML Project</span>
            <span>Estimates are guidance only and may vary by market stall.</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-[var(--bg-card)]/95 backdrop-blur border-t border-[var(--border)] pb-safe"
      >
        <div className="grid grid-cols-3">
          {navItems.map(({ id, mobileLabel, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id === "basket") setBasketSubTab("budget");
                  setTab(id);
                }}
                className={`min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  active ? "text-[var(--brand)]" : "text-[var(--muted)]"
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span>{mobileLabel}</span>
              </button>
            );
          })}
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
