"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ExternalLink,
  ShoppingBasket,
  Tag,
  Wallet,
} from "lucide-react";
import { COLAB_NOTEBOOK_URL, fetchMarkets, fetchPrices, formatPhp } from "@/lib/api";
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
const KG_STEP_STORAGE_KEY = "bp_kg_step";
const VALID_KG_STEPS = [0.25, 0.5, 1];

const DEFAULT_BASKET: Record<string, number> = {
  rice: 10,
  eggs: 12,
  meat_chicken_whole: 1,
  onions: 0.5,
};

function PriceBoardSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="h-40 rounded-2xl skeleton-shimmer" />
      <div className="h-24 rounded-2xl skeleton-shimmer" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-44 rounded-2xl skeleton-shimmer" />
        ))}
      </div>
    </div>
  );
}

export function BantayPresyoApp() {
  const [tab, setTab] = useState<AppTab>("board");
  const [quickBudget, setQuickBudget] = useState<number>(1000);
  const [budgetSyncKey, setBudgetSyncKey] = useState<number>(0);
  const [budgetSource, setBudgetSource] = useState<"suggested" | "basket">("suggested");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [selectedMarketId, setSelectedMarketId] = useState<string>("");
  const [prices, setPrices] = useState<PricesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [basket, setBasket] = useState<Record<string, number>>(DEFAULT_BASKET);
  const [basketHydrated, setBasketHydrated] = useState(false);
  const [kgStep, setKgStep] = useState<number>(0.25);
  const [trendTicker, setTrendTicker] = useState<string | null>(null);
  const [toastText, setToastText] = useState<string>("");
  const [toastVisible, setToastVisible] = useState(false);
  const [toastUndo, setToastUndo] = useState<(() => void) | null>(null);

  const showToast = (msg: string, undo?: () => void) => {
    setToastText(msg);
    setToastUndo(() => undo ?? null);
    setToastVisible(true);
  };

  // BP-07: Always reset scroll position to top when switching tabs
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [tab]);

  useEffect(() => {
    if (!toastVisible) return;
    const ms = toastUndo ? 4500 : 2200;
    const t = setTimeout(() => {
      setToastVisible(false);
      setToastUndo(null);
    }, ms);
    return () => clearTimeout(t);
  }, [toastVisible, toastText, toastUndo]);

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
      const savedStep = Number(window.localStorage.getItem(KG_STEP_STORAGE_KEY));
      if (VALID_KG_STEPS.includes(savedStep)) {
        setKgStep(savedStep);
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
      window.localStorage.setItem(KG_STEP_STORAGE_KEY, String(kgStep));
    } catch {
      // ignore
    }
  }, [basket, kgStep, basketHydrated]);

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

  const handleSelectMarket = (nextId: string) => {
    if (selectedMarketId && nextId !== selectedMarketId) {
      const hasItems = Object.values(basket).some((qty) => qty > 0);
      const nextName = markets.find((m) => m.geo_id === nextId)?.name;
      if (hasItems) {
        showToast(
          nextName
            ? `Switched to ${nextName} — basket repriced locally`
            : "Basket updated to new market prices",
        );
      }
    }
    setSelectedMarketId(nextId);
  };

  const handleToggleBasket = (item: PriceItem) => {
    if ((basket[item.ticker] ?? 0) > 0) {
      const snapshot = { ...basket };
      setBasket((prev) => {
        const next = { ...prev };
        delete next[item.ticker];
        return next;
      });
      showToast(`Removed ${item.name}`, () => {
        setBasket(snapshot);
        showToast(`Restored ${item.name}`);
      });
    } else {
      setBasket((prev) => ({ ...prev, [item.ticker]: item.default_qty }));
      showToast(`Added ${item.name} to basket`);
    }
  };

  const handleUpdateQty = (ticker: string, qty: number) => {
    if (qty <= 0) {
      const snapshot = { ...basket };
      const itemName = prices?.items.find((i) => i.ticker === ticker)?.name ?? ticker;
      setBasket((prev) => {
        const next = { ...prev };
        delete next[ticker];
        return next;
      });
      showToast(`Removed ${itemName}`, () => {
        setBasket(snapshot);
        showToast(`Restored ${itemName}`);
      });
      return;
    }
    setBasket((prev) => ({ ...prev, [ticker]: qty }));
  };

  const handleRemoveItem = (ticker: string) => {
    const snapshot = { ...basket };
    const itemName = prices?.items.find((i) => i.ticker === ticker)?.name ?? ticker;
    setBasket((prev) => {
      const next = { ...prev };
      delete next[ticker];
      return next;
    });
    showToast(`Removed ${itemName}`, () => {
      setBasket(snapshot);
      showToast(`Restored ${itemName}`);
    });
  };

  const handleClearBasket = () => {
    const snapshot = { ...basket };
    if (Object.keys(snapshot).length === 0) return;
    setBasket({});
    showToast("Cleared basket", () => {
      setBasket(snapshot);
      showToast("Restored basket");
    });
  };

  const handleQuickBudget = (amount: number) => {
    setQuickBudget(amount);
    setBudgetSource("suggested");
    setBudgetSyncKey((k) => k + 1);
    setTab("basket");
  };

  const handleOpenBudgetFromBasket = (amountPhp?: number) => {
    if (amountPhp && amountPhp > 0) {
      setQuickBudget(amountPhp);
      setBudgetSource("basket");
      setBudgetSyncKey((k) => k + 1);
    } else {
      setBudgetSource("suggested");
    }
    setTab("basket");
  };

  const handleLoadSuggested = (items: Record<string, number>) => {
    setBasket(items);
    setDrawerOpen(true);
    showToast("Suggested basket loaded");
  };

  const handleResetSample = () => {
    const snapshot = { ...basket };
    setBasket(DEFAULT_BASKET);
    const marketName = prices?.market.name;
    showToast(
      marketName ? `Loaded ${marketName} sample basket` : "Loaded sample basket",
      () => {
        setBasket(snapshot);
        showToast("Restored previous basket");
      },
    );
  };

  const navItems: { id: AppTab; label: string; mobileLabel: string; icon: typeof Tag }[] = [
    { id: "board", label: "Price Board", mobileLabel: "Prices", icon: Tag },
    { id: "basket", label: "Budget Worth", mobileLabel: "Budget", icon: Wallet },
    { id: "accuracy", label: "Accuracy", mobileLabel: "Accuracy", icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Unified Single-Row Sticky Navbar */}
      <header className="sticky top-0 z-30 bg-[var(--bg-surface)]/95 backdrop-blur border-b border-[var(--border)] shadow-[0_1px_2px_rgba(22,35,31,0.05)]">
        <div className="h-1 w-full bg-gradient-to-r from-[#0F6E56] via-[#1B8A6B] to-[#F2B84B]" aria-hidden="true" />
        {loading && prices && (
          <div className="h-0.5 w-full bg-[var(--brand-soft)] overflow-hidden" aria-hidden="true">
            <div className="h-full w-1/3 bg-[var(--brand)] rounded-full animate-progress-slide" />
          </div>
        )}

        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setTab("board")}
            className="flex items-center gap-2 sm:gap-2.5 text-left shrink-0 cursor-pointer group"
          >
            <BantayPresyoLogo className="w-9 h-9 shrink-0" />
            <div className="leading-tight hidden sm:block">
              <span className="block text-base font-extrabold tracking-tight text-[var(--ink)] group-hover:text-[var(--brand)] transition-colors">
                Bantay Presyo
              </span>
              <span className="block text-[11px] text-[var(--muted)]">
                {prices ? `${prices.forecast_label} forecast` : "PH wet-market guide"}
              </span>
            </div>
          </button>

          {/* Desktop Segmented Nav */}
          <nav
            aria-label="Main sections"
            className="hidden lg:inline-flex items-center rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border)] gap-0.5 shrink-0"
          >
            {navItems.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`min-h-[36px] px-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all duration-200 ease-fluid active:scale-[0.97] cursor-pointer ${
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

          {/* Right Controls: Market Picker + Basket Trigger (mobile/tablet only; desktop uses right-edge tab) */}
          <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial justify-end">
            {markets.length > 0 && (
              <MarketPicker
                markets={markets}
                selectedMarketId={selectedMarketId}
                onSelect={handleSelectMarket}
              />
            )}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={`Open shopping basket (${basketSummary.count} items)`}
              className="lg:hidden min-w-[42px] min-h-[42px] px-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink)] hover:border-[var(--brand)]/50 hover:text-[var(--brand)] inline-flex items-center justify-center gap-1.5 text-sm font-bold transition-all duration-200 ease-fluid active:scale-[0.97] shrink-0 cursor-pointer"
            >
              <span className="relative inline-flex">
                <ShoppingBasket className="w-4 h-4" aria-hidden="true" />
                {basketSummary.count > 0 && (
                  <span
                    key={basketSummary.count}
                    className="absolute -top-2 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--brand)] text-white text-[10px] font-bold tabular-nums inline-flex items-center justify-center animate-badge-pop"
                  >
                    {basketSummary.count}
                  </span>
                )}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-36 lg:pb-12">
        {error && (
          <div className="rounded-2xl bg-[var(--up-soft)] border border-[var(--up)]/20 text-[var(--up)] p-4 mb-5 text-sm font-medium">
            {error}
          </div>
        )}

        {tab === "accuracy" ? (
          <div key="accuracy" className="animate-tab-enter">
            <ModelAccuracy marketId={selectedMarketId} />
          </div>
        ) : loading && !prices ? (
          <PriceBoardSkeleton />
        ) : prices ? (
          tab === "board" ? (
            <div key="board" className="animate-tab-enter">
              <PriceBoard
                data={prices}
                basketTickers={basket}
                kgStep={kgStep}
                onChangeKgStep={setKgStep}
                onToggleBasket={handleToggleBasket}
                onUpdateQty={handleUpdateQty}
                onRemoveItem={handleRemoveItem}
                onQuickBudget={handleQuickBudget}
                onOpenTrend={(t) => setTrendTicker(t)}
                onOpenSimulator={() => setTrendTicker("rice")}
              />
            </div>
          ) : (
            <div key="basket" className="animate-tab-enter">
              <BasketBudget
                marketId={selectedMarketId}
                itemsCatalog={prices.items}
                basket={basket}
                initialBudget={quickBudget}
                initialMode={budgetSource}
                budgetSyncKey={budgetSyncKey}
                basketTotal={
                  basketSummary.count > 0
                    ? Number(basketSummary.forecastTotal.toFixed(2))
                    : undefined
                }
                basketCount={basketSummary.count}
                onLoadSuggested={handleLoadSuggested}
                onOpenBasket={() => setDrawerOpen(true)}
                onNotify={showToast}
              />
            </div>
          )
        ) : null}
      </main>

      {/* Desktop Right-Edge Pop-Up Basket Tab (single basket trigger on desktop) */}
      {prices && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-hidden={drawerOpen}
          tabIndex={drawerOpen ? -1 : 0}
          aria-label={`Open basket tab (${basketSummary.count} items, ${formatPhp(basketSummary.forecastTotal)})`}
          className={`hidden lg:flex fixed right-0 top-1/2 -translate-y-1/2 z-30 flex-col items-center gap-1.5 rounded-l-2xl bg-[var(--ink)] text-white px-3 py-3.5 shadow-xl border border-r-0 border-white/10 hover:bg-[var(--brand)] transition-all duration-300 ease-fluid will-change-transform cursor-pointer ${
            drawerOpen
              ? "translate-x-full opacity-0 pointer-events-none"
              : "translate-x-0 opacity-100 hover:-translate-x-0.5"
          }`}
        >
          <ChevronLeft className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
          <span className="relative inline-flex">
            <ShoppingBasket className="w-5 h-5" aria-hidden="true" />
            {basketSummary.count > 0 && (
              <span
                key={basketSummary.count}
                className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent)] text-[var(--ink)] text-[10px] font-extrabold tabular-nums inline-flex items-center justify-center animate-badge-pop"
              >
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

      {/* Mobile & Tablet Floating Sticky Basket Pill (BP-09) */}
      {prices && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-hidden={drawerOpen || Boolean(trendTicker)}
          tabIndex={drawerOpen || Boolean(trendTicker) ? -1 : 0}
          aria-label={`Open basket (${basketSummary.count} items, ${formatPhp(basketSummary.forecastTotal)})`}
          className={`lg:hidden fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 min-h-[46px] pl-3.5 pr-4 rounded-full bg-[var(--ink)] text-white shadow-xl border border-white/15 inline-flex items-center gap-2.5 active:scale-95 transition-all duration-300 ease-fluid cursor-pointer ${
            drawerOpen || Boolean(trendTicker)
              ? "translate-y-4 opacity-0 pointer-events-none"
              : "translate-y-0 opacity-100"
          }`}
        >
          <span className="relative inline-flex">
            <ShoppingBasket className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            {basketSummary.count > 0 && (
              <span
                key={basketSummary.count}
                className="absolute -top-2 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--accent)] text-[var(--ink)] text-[10px] font-extrabold tabular-nums inline-flex items-center justify-center animate-badge-pop"
              >
                {basketSummary.count}
              </span>
            )}
          </span>
          <span className="text-xs font-bold uppercase tracking-wide">Basket</span>
          {basketSummary.count > 0 && (
            <span className="pl-2 border-l border-white/20 text-xs font-extrabold tabular-nums text-[var(--accent)] whitespace-nowrap">
              {formatPhp(basketSummary.forecastTotal)}
            </span>
          )}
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
          kgStep={kgStep}
          onChangeKgStep={setKgStep}
          onUpdateQty={handleUpdateQty}
          onRemoveItem={handleRemoveItem}
          onClearBasket={handleClearBasket}
          onResetSample={handleResetSample}
          onOpenBudget={handleOpenBudgetFromBasket}
          onNotify={showToast}
        />
      )}

      {/* Toast Notification (always above drawers/modals) */}
      <div
        role="status"
        aria-live="polite"
        aria-hidden={!toastVisible}
        className={`fixed top-20 left-1/2 -translate-x-1/2 z-[80] max-w-[calc(100vw-2rem)] rounded-full bg-[var(--ink)] text-white px-4 py-2 text-xs sm:text-sm font-semibold shadow-lg inline-flex items-center gap-2.5 whitespace-nowrap transition-all duration-300 ease-fluid ${
          toastVisible
            ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
            : "opacity-0 -translate-y-3 scale-95 pointer-events-none"
        }`}
      >
        <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
        <span className="truncate">{toastText}</span>
        {toastVisible && toastUndo && (
          <button
            type="button"
            onClick={() => {
              const fn = toastUndo;
              setToastVisible(false);
              setToastUndo(null);
              fn();
            }}
            className="ml-1 rounded-full bg-[var(--accent)] text-[var(--ink)] px-2.5 py-0.5 text-xs font-extrabold hover:brightness-105 active:scale-95 transition-all cursor-pointer shrink-0"
          >
            Undo
          </button>
        )}
      </div>

      {/* Grounded 3-Column Footer */}
      <footer className="border-t border-[var(--border)] bg-[var(--bg-card)] mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-36 lg:pb-8 space-y-6">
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
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Navigate
              </h2>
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
                    onClick={() => setTab("basket")}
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
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Data &amp; Models
              </h2>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                World Bank Philippines RTFP (<span className="font-medium text-[var(--ink)]">PHL_2021_RTFP_v02_M</span>) · 109 markets · 32 food commodities. Powered by Linear Regression &amp; Decision Tree forecasts.
              </p>
              <a
                href={COLAB_NOTEBOOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand)] hover:underline"
              >
                <span>Open Colab Notebook</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
            <span>© 2026 Bantay Presyo · Group 7 Pamso ML Project</span>
            <span>Estimates are guidance only and may vary by market stall.</span>
          </div>
        </div>
      </footer>

      {/* Mobile & Tablet Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-[var(--bg-card)]/95 backdrop-blur border-t border-[var(--border)] pb-safe"
      >
        <div className="grid grid-cols-3">
          {navItems.map(({ id, mobileLabel, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-all duration-200 ease-fluid active:scale-[0.97] cursor-pointer ${
                  active ? "text-[var(--brand)]" : "text-[var(--muted)]"
                }`}
              >
                <span
                  className={`px-3 py-1 rounded-full transition-all duration-200 ease-fluid ${
                    active ? "bg-[var(--brand-soft)]" : ""
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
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
          itemsCatalog={prices?.items}
          onChangeTicker={(t) => setTrendTicker(t)}
          onClose={() => setTrendTicker(null)}
        />
      )}
    </div>
  );
}
