"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShoppingBasket,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  estimateBasket,
  estimateBudget,
  formatPhp,
  formatSignedPct,
  formatSignedPhp,
} from "@/lib/api";
import type { BasketResponse, BudgetResponse, PriceItem } from "@/lib/types";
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

interface BasketBudgetProps {
  marketId: string;
  itemsCatalog: PriceItem[];
  basket: Record<string, number>;
  initialBudget?: number;
  initialSubTab?: "budget" | "basket";
  onUpdateQty: (ticker: string, qty: number) => void;
  onRemoveItem: (ticker: string) => void;
  onClearBasket: () => void;
  onLoadSuggested: (items: Record<string, number>) => void;
  onResetSample: () => void;
  onNotify: (msg: string) => void;
  onJumpToBoard: () => void;
}

export function BasketBudget({
  marketId,
  itemsCatalog,
  basket,
  initialBudget = 1000,
  initialSubTab = "budget",
  onUpdateQty,
  onRemoveItem,
  onClearBasket,
  onLoadSuggested,
  onResetSample,
  onNotify,
  onJumpToBoard,
}: BasketBudgetProps) {
  const [subTab, setSubTab] = useState<"budget" | "basket">(initialSubTab);
  const [budgetInput, setBudgetInput] = useState(String(initialBudget));
  const [budgetResult, setBudgetResult] = useState<BudgetResponse | null>(null);
  const [budgetLoading, setBudgetLoading] = useState(false);
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [ppQuery, setPpQuery] = useState("");
  const [ppFilter, setPpFilter] = useState<"staples" | "all">("all");

  const [basketResult, setBasketResult] = useState<BasketResponse | null>(null);
  const [basketLoading, setBasketLoading] = useState(false);
  const [basketError, setBasketError] = useState<string | null>(null);
  const [addTicker, setAddTicker] = useState("rice");
  const [copiedTarget, setCopiedTarget] = useState<"suggested" | "basket" | null>(null);

  const copyChecklist = async (target: "suggested" | "basket") => {
    try {
      let text = "";
      if (target === "suggested" && budgetResult) {
        const lines = budgetResult.suggested_basket.map(
          (r) => `- ${r.qty} ${r.unit} ${r.name}: ${formatPhp(r.forecast_cost)}`,
        );
        text = [
          `Bantay Presyo Palengke List (${budgetResult.market.name}, ${budgetResult.forecast_label})`,
          `Budget: ${formatPhp(budgetResult.budget_php)}`,
          ...lines,
          `Total: ${formatPhp(budgetResult.suggested_total)} | Change left: ${formatPhp(budgetResult.remaining_php)}`,
        ].join("\n");
      } else if (target === "basket" && basketResult) {
        const lines = basketResult.items.map(
          (r) => `- ${r.qty} ${r.unit} ${r.name}: ${formatPhp(r.forecast_cost)}`,
        );
        text = [
          `Bantay Presyo Shopping Basket (${basketResult.market.name}, ${basketResult.forecast_label})`,
          ...lines,
          `Estimated Total: ${formatPhp(basketResult.forecast_total)} (${formatSignedPhp(basketResult.diff_php)} vs latest)`,
        ].join("\n");
      }
      if (!text) return;
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      onNotify("Shopping list copied!");
      setTimeout(() => setCopiedTarget((cur) => (cur === target ? null : cur)), 2000);
    } catch {
      onNotify("Could not copy automatically");
    }
  };

  useEffect(() => {
    setBudgetInput(String(initialBudget));
  }, [initialBudget]);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Compute budget ("Worth of ₱")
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

  // Compute custom basket
  const basketEntries = Object.entries(basket).filter(([, qty]) => qty > 0);
  const basketKey = JSON.stringify(basketEntries);

  useEffect(() => {
    if (basketEntries.length === 0) {
      setBasketResult(null);
      setBasketError(null);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      setBasketLoading(true);
      setBasketError(null);
      estimateBasket(
        marketId,
        basketEntries.map(([ticker, qty]) => ({ ticker, qty })),
      )
        .then((res) => {
          if (active) setBasketResult(res);
        })
        .catch((err) => {
          if (active) setBasketError(err instanceof Error ? err.message : "Failed to estimate basket");
        })
        .finally(() => {
          if (active) setBasketLoading(false);
        });
    }, 160);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketId, basketKey]);

  const catalogMap = useMemo(() => {
    const map: Record<string, PriceItem> = {};
    for (const item of itemsCatalog) map[item.ticker] = item;
    return map;
  }, [itemsCatalog]);

  const allocationSegments = useMemo(() => {
    if (!budgetResult || budgetResult.budget_php <= 0) return [];
    const byCat: Record<string, number> = {};
    for (const row of budgetResult.suggested_basket) {
      const cat = catalogMap[row.ticker]?.category ?? "Fruits & Staples";
      byCat[cat] = (byCat[cat] ?? 0) + row.forecast_cost;
    }
    const segs = Object.entries(byCat).map(([category, amount]) => ({
      label: category,
      amount,
      pct: (amount / budgetResult.budget_php) * 100,
      color: getCategoryPalette(category).fg,
    }));
    if (budgetResult.remaining_php > 0.01) {
      segs.push({
        label: "Change Left",
        amount: budgetResult.remaining_php,
        pct: (budgetResult.remaining_php / budgetResult.budget_php) * 100,
        color: "#D6CFC0",
      });
    }
    return segs;
  }, [budgetResult, catalogMap]);

  const filteredPurchasingPower = useMemo(() => {
    if (!budgetResult) return [];
    const needle = ppQuery.trim().toLowerCase();
    return budgetResult.purchasing_power.filter((row) => {
      if (ppFilter === "staples" && !CORE_STAPLE_TICKERS.has(row.ticker)) return false;
      if (needle && !row.name.toLowerCase().includes(needle) && !row.category.toLowerCase().includes(needle)) {
        return false;
      }
      return true;
    });
  }, [budgetResult, ppQuery, ppFilter]);

  const handleAddSelect = () => {
    const meta = catalogMap[addTicker];
    if (!meta) return;
    const current = basket[addTicker] ?? 0;
    onUpdateQty(addTicker, current > 0 ? current + (meta.unit === "piece" ? 1 : 0.5) : meta.default_qty);
  };

  const handleCustomizeSuggested = () => {
    if (!budgetResult || budgetResult.suggested_basket.length === 0) return;
    const next: Record<string, number> = {};
    for (const row of budgetResult.suggested_basket) {
      next[row.ticker] = row.qty;
    }
    onLoadSuggested(next);
    setSubTab("basket");
  };

  return (
    <div className="space-y-5">
      {/* Sub-mode Toggle */}
      <div className="inline-flex w-full sm:w-auto rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border)]">
        <button
          type="button"
          onClick={() => setSubTab("budget")}
          className={`flex-1 sm:flex-initial min-h-[44px] px-4 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            subTab === "budget"
              ? "bg-[var(--bg-card)] text-[var(--brand)] shadow-sm"
              : "text-[var(--muted)] hover:text-[var(--ink)]"
          }`}
        >
          <Wallet className="w-4 h-4" aria-hidden="true" /> My Budget (Worth of ₱)
        </button>
        <button
          type="button"
          onClick={() => setSubTab("basket")}
          className={`flex-1 sm:flex-initial min-h-[44px] px-4 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            subTab === "basket"
              ? "bg-[var(--bg-card)] text-[var(--brand)] shadow-sm"
              : "text-[var(--muted)] hover:text-[var(--ink)]"
          }`}
        >
          <ShoppingBasket className="w-4 h-4" aria-hidden="true" /> My Basket ({basketEntries.length})
        </button>
      </div>

      {subTab === "budget" ? (
        <div className="space-y-5">
          {/* Budget Input Card */}
          <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] p-4 sm:p-6">
            <label
              htmlFor="peso-budget-input"
              className="block text-sm font-bold text-[var(--ink)] mb-1"
            >
              How much is your wet-market budget?
            </label>
            <p className="text-xs sm:text-sm text-[var(--muted)] mb-4">
              See what your pesos can buy next month and get a balanced staple basket within budget.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
              <div className="relative w-full sm:max-w-xs">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-bold text-[var(--muted)]">
                  ₱
                </span>
                <input
                  id="peso-budget-input"
                  type="number"
                  min="1"
                  max="1000000"
                  step="50"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] pl-9 pr-4 text-lg font-bold tabular-nums text-[var(--ink)]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {BUDGET_PRESETS.map((preset) => {
                  const active = Number(budgetInput) === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBudgetInput(String(preset))}
                      className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--brand)] text-white"
                          : "bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      ₱{preset.toLocaleString()}
                    </button>
                  );
                })}
              </div>
            </div>
            {budgetError && (
              <p className="mt-3 text-sm font-medium text-[var(--up)]">{budgetError}</p>
            )}
          </section>

          {budgetLoading && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="h-72 rounded-2xl skeleton-shimmer" />
              <div className="h-72 rounded-2xl skeleton-shimmer" />
            </div>
          )}

          {!budgetLoading && budgetResult && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Suggested Basket */}
              <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[var(--ink)]">
                      Suggested Palengke Basket
                    </h3>
                    <p className="text-xs text-[var(--muted)]">
                      Fits inside {formatPhp(budgetResult.budget_php)} for {budgetResult.forecast_label}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-[var(--muted)]">Change left</p>
                    <p className="text-base font-extrabold text-[var(--brand)] tabular-nums">
                      {formatPhp(budgetResult.remaining_php)}
                    </p>
                  </div>
                </div>

                {/* Spending Allocation Bar */}
                {allocationSegments.length > 0 && (
                  <div className="space-y-2">
                    <div
                      className="h-3 w-full rounded-full overflow-hidden flex bg-[var(--bg-subtle)]"
                      role="img"
                      aria-label="Budget spending allocation by food category"
                    >
                      {allocationSegments.map((seg) => (
                        <div
                          key={seg.label}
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

                {budgetResult.suggested_basket.length === 0 ? (
                  <p className="rounded-xl bg-[var(--bg-surface)] p-4 text-sm text-[var(--muted)]">
                    Budget is too small for a minimum staple pack at forecast prices. Check individual purchasing power on the right.
                  </p>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--muted)]">
                            <th className="py-2 pr-2 font-semibold">Item</th>
                            <th className="py-2 px-2 font-semibold text-right">Qty</th>
                            <th className="py-2 pl-2 font-semibold text-right">Est. Cost</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)]">
                          {budgetResult.suggested_basket.map((row) => (
                            <tr key={row.ticker}>
                              <td className="py-2.5 pr-2">
                                <div className="flex items-center gap-2.5">
                                  <CommodityIcon
                                    ticker={row.ticker}
                                    category={catalogMap[row.ticker]?.category ?? "Fruits & Staples"}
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
                                {row.qty} {row.unit}
                              </td>
                              <td className="py-2.5 pl-2 text-right font-semibold tabular-nums whitespace-nowrap">
                                {formatPhp(row.forecast_cost)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-[var(--muted)]">
                          Forecast total ({budgetResult.forecast_label})
                        </p>
                        <p className="text-xl font-extrabold tabular-nums">
                          {formatPhp(budgetResult.suggested_total)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-[var(--muted)]">
                          Same basket at latest prices
                        </p>
                        <p className="text-sm font-semibold tabular-nums">
                          {formatPhp(budgetResult.suggested_latest_total)}{" "}
                          <span
                            className={
                              budgetResult.suggested_diff_php > 0
                                ? "text-[var(--up)]"
                                : budgetResult.suggested_diff_php < 0
                                  ? "text-[var(--down)]"
                                  : "text-[var(--muted)]"
                            }
                          >
                            ({formatSignedPhp(budgetResult.suggested_diff_php)})
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <button
                        type="button"
                        onClick={handleCustomizeSuggested}
                        className="flex-1 min-h-[44px] rounded-xl bg-[var(--brand)] text-white text-sm font-semibold hover:bg-[var(--brand-hover)] active:opacity-90 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <ShoppingBasket className="w-4 h-4" aria-hidden="true" />
                        Customize in My Basket
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => copyChecklist("suggested")}
                        className="min-h-[44px] px-4 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--ink)] hover:bg-[var(--bg-subtle)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {copiedTarget === "suggested" ? (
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
              <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[var(--ink)]">
                      What {formatPhp(budgetResult.budget_php)} Buys You
                    </h3>
                    <p className="text-xs text-[var(--muted)]">
                      Quantity affordable now vs. {budgetResult.forecast_label}
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg bg-[var(--bg-subtle)] p-0.5 border border-[var(--border)] self-start">
                    <button
                      type="button"
                      onClick={() => setPpFilter("staples")}
                      className={`min-h-[34px] px-2.5 rounded-md text-xs font-semibold cursor-pointer ${
                        ppFilter === "staples"
                          ? "bg-[var(--bg-card)] text-[var(--brand)] shadow-sm"
                          : "text-[var(--muted)]"
                      }`}
                    >
                      Staples
                    </button>
                    <button
                      type="button"
                      onClick={() => setPpFilter("all")}
                      className={`min-h-[34px] px-2.5 rounded-md text-xs font-semibold cursor-pointer ${
                        ppFilter === "all"
                          ? "bg-[var(--bg-card)] text-[var(--brand)] shadow-sm"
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
                    placeholder="Filter purchasing power list..."
                    aria-label="Filter purchasing power items"
                    className="w-full min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm"
                  />
                </div>

                <div className="max-h-[420px] overflow-y-auto overflow-x-auto pr-1">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-[var(--bg-card)] z-10">
                      <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--muted)]">
                        <th className="py-2 pr-2 font-semibold">Commodity</th>
                        <th className="py-2 px-2 font-semibold text-right">Now</th>
                        <th className="py-2 px-2 font-semibold text-right">Next Mo</th>
                        <th className="py-2 pl-2 font-semibold text-right">Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {filteredPurchasingPower.map((row) => (
                        <tr key={row.ticker}>
                          <td className="py-2 pr-2">
                            <div className="flex items-center gap-2.5">
                              <CommodityIcon
                                ticker={row.ticker}
                                category={row.category}
                                size="sm"
                              />
                              <div>
                                <div className="font-medium text-[var(--ink)]">{row.name}</div>
                                <div className="text-[11px] text-[var(--muted)]">{row.unit}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums text-[var(--muted)]">
                            {row.latest_qty_affordable.toFixed(2)}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums font-bold text-[var(--ink)]">
                            {row.forecast_qty_affordable.toFixed(2)}
                          </td>
                          <td
                            className={`py-2 pl-2 text-right tabular-nums font-semibold ${
                              row.qty_diff < 0
                                ? "text-[var(--up)]"
                                : row.qty_diff > 0
                                  ? "text-[var(--down)]"
                                  : "text-[var(--muted)]"
                            }`}
                          >
                            {row.qty_diff > 0 ? "+" : ""}
                            {row.qty_diff.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Add Item Bar */}
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] p-4 flex flex-col sm:flex-row gap-2.5">
            <select
              value={addTicker}
              onChange={(e) => setAddTicker(e.target.value)}
              aria-label="Select item to add to basket"
              className="flex-1 min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm font-medium text-[var(--ink)]"
            >
              {itemsCatalog.map((item) => (
                <option key={item.ticker} value={item.ticker}>
                  {item.name} ({item.unit}) — {formatPhp(item.forecast)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddSelect}
              className="min-h-[44px] px-5 rounded-xl bg-[var(--brand)] text-white text-sm font-semibold hover:bg-[var(--brand-hover)] active:opacity-90 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" /> Add Item
            </button>
            <button
              type="button"
              onClick={onResetSample}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border)] text-sm font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Sample
            </button>
            {basketEntries.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => copyChecklist("basket")}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--border)] text-sm font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedTarget === "basket" ? (
                    <>
                      <Check className="w-4 h-4 text-[var(--down)]" aria-hidden="true" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" aria-hidden="true" /> Copy List
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClearBasket}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--border)] text-sm font-medium text-[var(--muted)] hover:text-[var(--up)] hover:border-[var(--up)]/40 cursor-pointer"
                >
                  Clear
                </button>
              </>
            )}
          </div>

          {basketEntries.length === 0 ? (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] p-10 text-center space-y-3">
              <ShoppingBasket className="w-8 h-8 mx-auto text-[var(--muted)]" aria-hidden="true" />
              <p className="font-semibold text-[var(--ink)]">Your basket is empty</p>
              <p className="text-sm text-[var(--muted)]">
                Add staples above, load the sample basket, or pick items from the Price Board.
              </p>
              <button
                type="button"
                onClick={onJumpToBoard}
                className="min-h-[44px] px-5 rounded-xl bg-[var(--brand)] text-white text-sm font-semibold hover:bg-[var(--brand-hover)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                Browse Price Board <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {basketResult && (
                <div className="rounded-2xl bg-[var(--brand)] text-white p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs text-white/80">
                      Estimated Next Month ({basketResult.forecast_label})
                    </p>
                    <p className="text-3xl font-extrabold tabular-nums">
                      {formatPhp(basketResult.forecast_total)}
                    </p>
                    <p className="text-xs text-white/80 tabular-nums mt-0.5">
                      Range: {formatPhp(basketResult.low_total)} – {formatPhp(basketResult.high_total)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-white/80">
                      At Latest Prices ({basketResult.latest_label})
                    </p>
                    <p className="text-xl font-bold tabular-nums">
                      {formatPhp(basketResult.latest_total)}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-xs text-white/80">Expected Difference</p>
                    <p className="text-xl font-bold tabular-nums">
                      {formatSignedPhp(basketResult.diff_php)}
                    </p>
                    <p className="text-xs text-white/85 tabular-nums">
                      {formatSignedPct(basketResult.diff_pct)}
                    </p>
                  </div>
                </div>
              )}

              {basketError && (
                <div className="rounded-xl bg-[var(--up-soft)] text-[var(--up)] p-4 text-sm font-medium">
                  {basketError}
                </div>
              )}

              <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] overflow-hidden">
                {basketLoading && !basketResult ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-[var(--muted)]">
                    <Loader2 className="w-5 h-5 animate-spin" /> Estimating basket...
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--border)]">
                    {basketEntries.map(([ticker, qty]) => {
                      const meta = catalogMap[ticker];
                      const row = basketResult?.items.find((r) => r.ticker === ticker);
                      const step = meta?.unit === "piece" ? 1 : 0.5;
                      return (
                        <li
                          key={ticker}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <CommodityIcon
                              ticker={ticker}
                              category={meta?.category ?? "Fruits & Staples"}
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-[var(--ink)] truncate">
                                {meta?.name ?? ticker}
                              </p>
                              <p className="text-xs text-[var(--muted)] tabular-nums">
                                {meta
                                  ? `${formatPhp(meta.forecast)}/${meta.unit} forecast · ${formatPhp(meta.latest)} now`
                                  : ""}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3">
                            <div className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(ticker, Math.max(0, Number((qty - step).toFixed(2))))}
                                aria-label={`Decrease quantity of ${meta?.name ?? ticker}`}
                                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center hover:bg-[var(--bg-subtle)] rounded-l-xl cursor-pointer"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <input
                                type="number"
                                min="0"
                                step={step}
                                value={qty}
                                aria-label={`Quantity of ${meta?.name ?? ticker}`}
                                onChange={(e) => {
                                  const v = Number(e.target.value);
                                  onUpdateQty(ticker, Number.isFinite(v) && v >= 0 ? v : 0);
                                }}
                                className="w-16 text-center text-sm font-bold tabular-nums bg-transparent"
                              />
                              <button
                                type="button"
                                onClick={() => onUpdateQty(ticker, Number((qty + step).toFixed(2)))}
                                aria-label={`Increase quantity of ${meta?.name ?? ticker}`}
                                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center hover:bg-[var(--bg-subtle)] rounded-r-xl cursor-pointer"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="min-w-[92px] text-right">
                              <p className="text-sm font-bold tabular-nums">
                                {row ? formatPhp(row.forecast_cost) : "—"}
                              </p>
                              <p
                                className={`text-[11px] tabular-nums font-medium ${
                                  row && row.diff_php > 0
                                    ? "text-[var(--up)]"
                                    : row && row.diff_php < 0
                                      ? "text-[var(--down)]"
                                      : "text-[var(--muted)]"
                                }`}
                              >
                                {row ? formatSignedPhp(row.diff_php) : ""}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => onRemoveItem(ticker)}
                              aria-label={`Remove ${meta?.name ?? ticker}`}
                              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-[var(--muted)] hover:text-[var(--up)] hover:bg-[var(--up-soft)] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
