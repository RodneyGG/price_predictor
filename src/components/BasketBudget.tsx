"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Copy, Search, ShoppingBasket } from "lucide-react";
import { estimateBudget, formatPhp, formatSignedPct, formatSignedPhp } from "@/lib/api";
import type { BudgetResponse, PriceItem } from "@/lib/types";
import { CommodityIcon, getCategoryPalette } from "./Icons";

const BUDGET_PRESETS = [200, 500, 1000, 2000];
const CORE_STAPLE_TICKERS = new Set([
  "rice",
  "eggs",
  "meat_chicken_whole",
  "meat_pork",
  "fish_tilapia",
  "onions",
  "tomatoes",
  "garlic",
]);

const formatQty = (value: number) =>
  value.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

interface BasketBudgetProps {
  marketId: string;
  itemsCatalog: PriceItem[];
  basket: Record<string, number>;
  initialBudget?: number;
  initialMode?: "suggested" | "basket";
  budgetSyncKey?: number;
  basketTotal?: number;
  basketCount?: number;
  onLoadSuggested: (items: Record<string, number>) => void;
  onOpenBasket: () => void;
  onNotify: (msg: string) => void;
}

export function BasketBudget({
  marketId,
  itemsCatalog,
  basket,
  initialBudget = 1000,
  initialMode = "suggested",
  budgetSyncKey = 0,
  basketTotal,
  basketCount = 0,
  onLoadSuggested,
  onOpenBasket,
  onNotify,
}: BasketBudgetProps) {
  const [budgetInput, setBudgetInput] = useState(String(initialBudget));
  const [basketView, setBasketView] = useState<"suggested" | "basket">(initialMode);
  const [budgetResult, setBudgetResult] = useState<BudgetResponse | null>(null);
  const [budgetLoading, setBudgetLoading] = useState(false);
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [ppQuery, setPpQuery] = useState("");
  const [ppFilter, setPpFilter] = useState<"staples" | "all">("all");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setBudgetInput(String(initialBudget));
    setBasketView(initialMode);
  }, [initialBudget, initialMode, budgetSyncKey]);

  useEffect(() => {
    const amount = Number(budgetInput);
    if (!Number.isFinite(amount) || amount <= 0) {
      setBudgetResult(null);
      setBudgetError("Enter a budget greater than ₱0.");
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      setBudgetLoading(true);
      setBudgetError(null);
      estimateBudget(marketId, amount)
        .then((res) => {
          if (active) setBudgetResult(res);
        })
        .catch((err) => {
          if (active) setBudgetError(err instanceof Error ? err.message : "Failed to compute budget");
        })
        .finally(() => {
          if (active) setBudgetLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [marketId, budgetInput]);

  const catalogMap = useMemo(() => {
    const map: Record<string, PriceItem> = {};
    for (const item of itemsCatalog) map[item.ticker] = item;
    return map;
  }, [itemsCatalog]);

  const myBasketData = useMemo(() => {
    const rows = Object.entries(basket)
      .filter(([, qty]) => qty > 0)
      .map(([ticker, qty]) => {
        const meta = catalogMap[ticker];
        if (!meta) return null;
        return {
          ticker: meta.ticker,
          name: meta.name,
          unit: meta.unit,
          category: meta.category,
          qty,
          latest_unit_price: meta.latest,
          forecast_unit_price: meta.forecast,
          latest_cost: meta.latest * qty,
          forecast_cost: meta.forecast * qty,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    const forecastTotal = rows.reduce((sum, r) => sum + r.forecast_cost, 0);
    const latestTotal = rows.reduce((sum, r) => sum + r.latest_cost, 0);
    const diffPhp = forecastTotal - latestTotal;
    const diffPct = latestTotal > 0 ? (diffPhp / latestTotal) * 100 : 0;
    return { rows, forecastTotal, latestTotal, diffPhp, diffPct };
  }, [basket, catalogMap]);

  const showingMyBasket = basketView === "basket" && myBasketData.rows.length > 0;

  const activeRows = useMemo(() => {
    if (showingMyBasket) return myBasketData.rows;
    if (!budgetResult) return [];
    return budgetResult.suggested_basket.map((row) => ({
      ...row,
      category: catalogMap[row.ticker]?.category ?? "Fruits & Staples",
    }));
  }, [showingMyBasket, myBasketData.rows, budgetResult, catalogMap]);

  const activeTotals = useMemo(() => {
    if (showingMyBasket) {
      return {
        forecast: myBasketData.forecastTotal,
        latest: myBasketData.latestTotal,
        diffPhp: myBasketData.diffPhp,
        diffPct: myBasketData.diffPct,
      };
    }
    const forecast = budgetResult?.suggested_total ?? 0;
    const latest = budgetResult?.suggested_latest_total ?? 0;
    const diffPhp = budgetResult?.suggested_diff_php ?? 0;
    const diffPct = latest > 0 ? (diffPhp / latest) * 100 : 0;
    return { forecast, latest, diffPhp, diffPct };
  }, [showingMyBasket, myBasketData, budgetResult]);

  const allocationSegments = useMemo(() => {
    if (!budgetResult) return [];
    const denom = Math.max(budgetResult.budget_php, activeTotals.forecast);
    if (denom <= 0) return [];
    const byCat: Record<string, number> = {};
    for (const row of activeRows) {
      byCat[row.category] = (byCat[row.category] ?? 0) + row.forecast_cost;
    }
    const segs = Object.entries(byCat).map(([category, amount]) => ({
      label: category,
      amount,
      pct: (amount / denom) * 100,
      color: getCategoryPalette(category).fg,
    }));
    const unused = budgetResult.budget_php - activeTotals.forecast;
    if (unused > 0.01) {
      segs.push({
        label: "Unused Budget",
        amount: unused,
        pct: (unused / denom) * 100,
        color: "#D6CFC0",
      });
    }
    return segs;
  }, [budgetResult, activeRows, activeTotals.forecast]);

  const filteredPurchasingPower = useMemo(() => {
    if (!budgetResult) return [];
    const needle = ppQuery.trim().toLowerCase();
    return budgetResult.purchasing_power.filter((row) => {
      if (ppFilter === "staples" && !CORE_STAPLE_TICKERS.has(row.ticker)) return false;
      if (
        needle &&
        !row.name.toLowerCase().includes(needle) &&
        !row.category.toLowerCase().includes(needle)
      ) {
        return false;
      }
      return true;
    });
  }, [budgetResult, ppQuery, ppFilter]);

  const handleLoadIntoBasket = () => {
    if (!budgetResult || budgetResult.suggested_basket.length === 0) return;
    const next: Record<string, number> = {};
    for (const row of budgetResult.suggested_basket) {
      next[row.ticker] = row.qty;
    }
    onLoadSuggested(next);
  };

  const handleCopyList = async () => {
    if (!budgetResult || activeRows.length === 0) return;
    try {
      const title = showingMyBasket ? "My Basket" : "Suggested Staple Basket";
      const lines = activeRows.map(
        (r) => `- ${r.qty} ${r.unit} ${r.name}: ${formatPhp(r.forecast_cost)}`,
      );
      const diffLabel = `${formatSignedPhp(activeTotals.diffPhp)} (${formatSignedPct(activeTotals.diffPct)})`;
      const unused = budgetResult.budget_php - activeTotals.forecast;
      const budgetNote =
        unused >= -0.01
          ? `Unused budget: ${formatPhp(Math.max(0, unused))}`
          : `Over budget by: ${formatPhp(Math.abs(unused))}`;
      const text = [
        `Bantay Presyo ${title} (${budgetResult.market.name}, ${budgetResult.forecast_label})`,
        `Budget: ${formatPhp(budgetResult.budget_php)}`,
        ...lines,
        `Total: ${formatPhp(activeTotals.forecast)} | Est. price change: ${diffLabel} | ${budgetNote}`,
      ].join("\n");
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify("Shopping list copied!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify("Could not copy automatically");
    }
  };

  return (
    <div className="space-y-5">
      {/* Focused Budget Input Hero */}
      <section className="rounded-2xl bg-gradient-to-br from-[#FDF9EE] via-[#FFFFFF] to-[#F1F9F6] border border-[#E8D9B5]/60 shadow-xs p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink)]">
              What Is Your Budget Worth?
            </h1>
            <p className="text-xs sm:text-sm text-[var(--muted)]">
              Enter your palengke budget to get a balanced staple list and compare how much you can buy next month.
            </p>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Need to tweak items? Open the <strong className="text-[var(--ink)]">Basket</strong> drawer anytime.
          </p>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-3 sm:items-center">
          <div className="relative w-full sm:max-w-xs">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-bold text-[var(--muted)]">
              ₱
            </span>
            <input
              id="peso-budget-input"
              type="number"
              min="1"
              max="1000000"
              step="any"
              aria-label="Enter wet-market budget in Philippine pesos"
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] pl-9 pr-4 text-lg font-extrabold tabular-nums text-[var(--ink)]"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {BUDGET_PRESETS.map((preset) => {
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setBudgetInput(String(preset));
                    setBasketView("suggested");
                  }}
                  className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold tabular-nums transition-all duration-200 ease-fluid active:scale-[0.97] cursor-pointer ${
                    !showingMyBasket && Number(budgetInput) === preset
                      ? "bg-[var(--brand)] text-white"
                      : "bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  ₱{preset.toLocaleString()}
                </button>
              );
            })}
            {basketTotal !== undefined && basketTotal > 0 && (
              <button
                type="button"
                onClick={() => {
                  setBudgetInput(String(basketTotal));
                  setBasketView("basket");
                }}
                title={
                  basketCount > 0
                    ? `View your current basket breakdown (${basketCount} items)`
                    : "View your current basket breakdown"
                }
                className={`min-h-[44px] px-3.5 rounded-xl text-sm font-semibold tabular-nums inline-flex items-center gap-1.5 transition-all duration-200 ease-fluid active:scale-[0.97] cursor-pointer ${
                  showingMyBasket && Math.abs(Number(budgetInput) - basketTotal) < 0.01
                    ? "bg-[var(--ink)] text-white shadow-xs"
                    : "bg-[var(--brand-soft)] border border-[var(--brand)]/25 text-[var(--brand)] hover:bg-[var(--brand)]/15"
                }`}
              >
                <ShoppingBasket className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>My Basket ({formatPhp(basketTotal)})</span>
              </button>
            )}
          </div>
        </div>
        {budgetError && (
          <p className="mt-3 text-sm font-medium text-[var(--up)]">{budgetError}</p>
        )}
      </section>

      {budgetLoading && !budgetResult && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5" aria-hidden="true">
          <div className="h-80 rounded-2xl skeleton-shimmer" />
          <div className="h-80 rounded-2xl skeleton-shimmer" />
        </div>
      )}

      {budgetResult && (
        <div
          className={`grid grid-cols-1 lg:grid-cols-2 lg:items-start gap-5 transition-opacity duration-200 ease-fluid ${
            budgetLoading ? "opacity-60" : "opacity-100"
          }`}
        >
          {/* Basket Breakdown: User's My Basket OR Preset Suggested Staples */}
          <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] shadow-xs p-4 sm:p-5 space-y-4 flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[var(--ink)]">
                  {showingMyBasket ? "Your Basket Breakdown" : "Suggested Staple Basket"}
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  {showingMyBasket
                    ? `${myBasketData.rows.length} items from your basket · ${budgetResult.forecast_label}`
                    : `Preset staple mix within ${formatPhp(budgetResult.budget_php)} for ${budgetResult.forecast_label}`}
                </p>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <p className="text-[11px] text-[var(--muted)]">Est. price change</p>
                <p
                  className={`text-base font-extrabold tabular-nums ${
                    activeTotals.diffPct > 0
                      ? "text-[var(--up)]"
                      : activeTotals.diffPct < 0
                        ? "text-[var(--down)]"
                        : "text-[var(--ink)]"
                  }`}
                >
                  {formatSignedPct(activeTotals.diffPct)}
                </p>
              </div>
            </div>

            {myBasketData.rows.length > 0 && (
              <div className="inline-flex rounded-lg bg-[var(--bg-subtle)] p-0.5 border border-[var(--border)] self-start">
                <button
                  type="button"
                  onClick={() => setBasketView("basket")}
                  className={`min-h-[32px] px-3 rounded-md text-xs font-semibold whitespace-nowrap transition-all duration-200 ease-fluid active:scale-[0.97] cursor-pointer ${
                    showingMyBasket
                      ? "bg-[var(--bg-card)] text-[var(--brand)] shadow-xs"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  My Basket ({myBasketData.rows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setBasketView("suggested")}
                  className={`min-h-[32px] px-3 rounded-md text-xs font-semibold whitespace-nowrap transition-all duration-200 ease-fluid active:scale-[0.97] cursor-pointer ${
                    !showingMyBasket
                      ? "bg-[var(--bg-card)] text-[var(--brand)] shadow-xs"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  Suggested
                </button>
              </div>
            )}

            {allocationSegments.length > 0 && (
              <div className="space-y-2">
                <div
                  className="h-2.5 w-full rounded-full overflow-hidden flex bg-[var(--bg-subtle)]"
                  role="img"
                  aria-label="Budget spending allocation by food category"
                >
                  {allocationSegments.map((seg) => (
                    <div
                      key={seg.label}
                      className="transition-all duration-500 ease-fluid"
                      style={{ width: `${Math.max(seg.pct, 0)}%`, backgroundColor: seg.color }}
                      title={`${seg.label}: ${formatPhp(seg.amount)}`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--muted)]">
                  {allocationSegments.map((seg) => (
                    <span key={seg.label} className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                        style={{ backgroundColor: seg.color }}
                        aria-hidden="true"
                      />
                      <span>
                        {seg.label}{" "}
                        <strong className="text-[var(--ink)] tabular-nums">
                          {seg.pct.toFixed(0)}%
                        </strong>
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {activeRows.length === 0 ? (
              <p className="rounded-xl bg-[var(--bg-surface)] p-4 text-sm text-[var(--muted)]">
                Budget is too small for a minimum staple pack at forecast prices. Check individual purchasing power on the right.
              </p>
            ) : (
              <>
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--muted)]">
                        <th className="py-2 pr-2 font-semibold">Item</th>
                        <th className="py-2 px-2 font-semibold text-right">Qty</th>
                        <th className="py-2 pl-2 font-semibold text-right">Est. Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {activeRows.map((row) => (
                        <tr key={row.ticker} className="transition-colors duration-150 hover:bg-[var(--bg-surface)]/70">
                          <td className="py-2.5 pr-2">
                            <div className="flex items-center gap-2.5">
                              <CommodityIcon
                                ticker={row.ticker}
                                category={row.category}
                                size="sm"
                              />
                              <div>
                                <div className="font-semibold text-[var(--ink)]">{row.name}</div>
                                <div className="text-xs text-[var(--muted)] tabular-nums">
                                  {formatPhp(row.forecast_unit_price)}/{row.unit}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-[var(--ink)] whitespace-nowrap">
                            {row.qty.toLocaleString("en-PH", { maximumFractionDigits: 2 })} {row.unit}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-semibold tabular-nums whitespace-nowrap">
                            {formatPhp(row.forecast_cost)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-[var(--muted)]">
                        Forecast total ({budgetResult.forecast_label})
                      </p>
                      <p className="text-xl font-extrabold tabular-nums">
                        {formatPhp(activeTotals.forecast)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-[var(--muted)]">
                        Same basket now
                      </p>
                      <p className="text-sm font-semibold tabular-nums">
                        {formatPhp(activeTotals.latest)}{" "}
                        <span
                          className={
                            activeTotals.diffPhp > 0
                              ? "text-[var(--up)]"
                              : activeTotals.diffPhp < 0
                                ? "text-[var(--down)]"
                                : "text-[var(--muted)]"
                          }
                        >
                          ({formatSignedPhp(activeTotals.diffPhp)})
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--muted)]">
                      {budgetResult.budget_php - activeTotals.forecast >= -0.01
                        ? "Unused budget"
                        : "Over entered budget"}
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        budgetResult.budget_php - activeTotals.forecast >= -0.01
                          ? "text-[var(--ink)]"
                          : "text-[var(--up)]"
                      }`}
                    >
                      {formatPhp(Math.abs(budgetResult.budget_php - activeTotals.forecast))}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  {showingMyBasket ? (
                    <button
                      type="button"
                      onClick={onOpenBasket}
                      className="flex-1 min-h-[44px] rounded-xl bg-[var(--ink)] text-white text-sm font-semibold hover:bg-[#1e312b] inline-flex items-center justify-center gap-2 transition-all duration-200 ease-fluid active:scale-[0.97] cursor-pointer"
                    >
                      <ShoppingBasket className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                      Edit in Basket
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleLoadIntoBasket}
                      className="flex-1 min-h-[44px] rounded-xl bg-[var(--brand)] text-white text-sm font-semibold hover:bg-[var(--brand-hover)] inline-flex items-center justify-center gap-2 transition-all duration-200 ease-fluid active:scale-[0.97] cursor-pointer"
                    >
                      <ShoppingBasket className="w-4 h-4" aria-hidden="true" />
                      Load into Basket
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyList}
                    className="min-h-[44px] px-4 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--ink)] hover:bg-[var(--bg-subtle)] inline-flex items-center justify-center gap-1.5 transition-all duration-200 ease-fluid active:scale-[0.97] cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 text-[var(--down)]" aria-hidden="true" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" aria-hidden="true" /> Copy List
                      </>
                    )}
                  </button>
                </div>
              </>
            )}
          </section>

          {/* Single-Item Purchasing Power */}
          <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] shadow-xs p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[var(--ink)] tabular-nums leading-snug">
                  What {formatPhp(budgetResult.budget_php)} Buys You
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Quantity affordable now vs. {budgetResult.forecast_label}
                </p>
              </div>
              <div className="inline-flex shrink-0 rounded-lg bg-[var(--bg-subtle)] p-0.5 border border-[var(--border)] self-start">
                <button
                  type="button"
                  onClick={() => setPpFilter("staples")}
                  className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold whitespace-nowrap transition-all duration-200 ease-fluid active:scale-[0.97] cursor-pointer ${
                    ppFilter === "staples"
                      ? "bg-[var(--bg-card)] text-[var(--brand)] shadow-xs"
                      : "text-[var(--muted)]"
                  }`}
                >
                  Staples
                </button>
                <button
                  type="button"
                  onClick={() => setPpFilter("all")}
                  className={`min-h-[32px] px-2.5 rounded-md text-xs font-semibold whitespace-nowrap transition-all duration-200 ease-fluid active:scale-[0.97] cursor-pointer ${
                    ppFilter === "all"
                      ? "bg-[var(--bg-card)] text-[var(--brand)] shadow-xs"
                      : "text-[var(--muted)]"
                  }`}
                >
                  All 32
                </button>
              </div>
            </div>

            <div className="relative">
              <Search
                className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={ppQuery}
                onChange={(e) => setPpQuery(e.target.value)}
                placeholder="Filter foods..."
                aria-label="Filter purchasing power items"
                className="w-full min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm"
              />
            </div>

            <div className="max-h-[520px] overflow-y-auto overflow-x-auto -mx-1 px-1">
              <table className="w-full text-xs sm:text-sm border-separate border-spacing-0">
                <thead>
                  <tr className="text-left text-xs text-[var(--muted)]">
                    <th className="sticky top-0 z-10 bg-[var(--bg-card)] border-b border-[var(--border)] py-2 pr-2 font-semibold whitespace-nowrap">
                      Commodity
                    </th>
                    <th className="sticky top-0 z-10 bg-[var(--bg-card)] border-b border-[var(--border)] py-2 px-2 font-semibold text-right whitespace-nowrap">
                      Now
                    </th>
                    <th className="sticky top-0 z-10 bg-[var(--bg-card)] border-b border-[var(--border)] py-2 px-2 font-semibold text-right whitespace-nowrap">
                      Next Mo
                    </th>
                    <th className="sticky top-0 z-10 bg-[var(--bg-card)] border-b border-[var(--border)] py-2 pl-2 font-semibold text-right whitespace-nowrap">
                      Diff
                    </th>
                  </tr>
                </thead>
                <tbody className="[&_tr:not(:last-child)_td]:border-b [&_tr:not(:last-child)_td]:border-[var(--border)]">
                  {filteredPurchasingPower.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-sm text-[var(--muted)]">
                        No foods match &ldquo;{ppQuery}&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    filteredPurchasingPower.map((row) => (
                      <tr key={row.ticker} className="transition-colors duration-150 hover:bg-[var(--bg-surface)]/70">
                        <td className="py-2 pr-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CommodityIcon
                              ticker={row.ticker}
                              category={row.category}
                              size="sm"
                            />
                            <div className="min-w-0 leading-tight">
                              <div className="font-medium text-[var(--ink)]">{row.name}</div>
                              <div className="text-[11px] text-[var(--muted)]">{row.unit}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums text-[var(--muted)] whitespace-nowrap">
                          {formatQty(row.latest_qty_affordable)}
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums font-bold text-[var(--ink)] whitespace-nowrap">
                          {formatQty(row.forecast_qty_affordable)}
                        </td>
                        <td
                          className={`py-2 pl-2 text-right tabular-nums font-semibold whitespace-nowrap ${
                            row.qty_diff < 0
                              ? "text-[var(--up)]"
                              : row.qty_diff > 0
                                ? "text-[var(--down)]"
                                : "text-[var(--muted)]"
                          }`}
                        >
                          {row.qty_diff > 0 ? "+" : row.qty_diff < 0 ? "-" : ""}
                          {formatQty(Math.abs(row.qty_diff))}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
