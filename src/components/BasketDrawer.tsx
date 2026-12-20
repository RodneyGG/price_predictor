"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBasket,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { formatPhp, formatSignedPct, formatSignedPhp } from "@/lib/api";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import type { Market, PriceItem } from "@/lib/types";
import { CommodityIcon } from "./Icons";

const KG_STEPS = [0.25, 0.5, 1];

interface BasketDrawerProps {
  open: boolean;
  onClose: () => void;
  market: Market;
  forecastLabel: string;
  latestLabel: string;
  itemsCatalog: PriceItem[];
  basket: Record<string, number>;
  kgStep: number;
  onChangeKgStep: (step: number) => void;
  onUpdateQty: (ticker: string, qty: number) => void;
  onRemoveItem: (ticker: string) => void;
  onClearBasket: () => void;
  onResetSample: () => void;
  onOpenBudget: (amountPhp?: number) => void;
  onNotify: (msg: string) => void;
}

export function BasketDrawer({
  open,
  onClose,
  market,
  forecastLabel,
  latestLabel,
  itemsCatalog,
  basket,
  kgStep,
  onChangeKgStep,
  onUpdateQty,
  onRemoveItem,
  onClearBasket,
  onResetSample,
  onOpenBudget,
  onNotify,
}: BasketDrawerProps) {
  const [copied, setCopied] = useState(false);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const catalogMap = useMemo(() => {
    const map: Record<string, PriceItem> = {};
    for (const item of itemsCatalog) map[item.ticker] = item;
    return map;
  }, [itemsCatalog]);

  const rows = useMemo(() => {
    return Object.entries(basket)
      .filter(([, qty]) => qty > 0)
      .map(([ticker, qty]) => {
        const meta = catalogMap[ticker];
        if (!meta) return null;
        return {
          meta,
          qty,
          latestCost: meta.latest * qty,
          forecastCost: meta.forecast * qty,
          lowCost: meta.low * qty,
          highCost: meta.high * qty,
          diff: (meta.forecast - meta.latest) * qty,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
  }, [basket, catalogMap]);

  const totals = useMemo(() => {
    const latest = rows.reduce((s, r) => s + r.latestCost, 0);
    const forecast = rows.reduce((s, r) => s + r.forecastCost, 0);
    const low = rows.reduce((s, r) => s + r.lowCost, 0);
    const high = rows.reduce((s, r) => s + r.highCost, 0);
    const diff = forecast - latest;
    const pct = latest > 0 ? (diff / latest) * 100 : 0;
    return { latest, forecast, low, high, diff, pct };
  }, [rows]);

  const handleCopy = async () => {
    if (rows.length === 0) return;
    try {
      const lines = rows.map(
        (r) => `- ${r.qty} ${r.meta.unit} ${r.meta.name}: ${formatPhp(r.forecastCost)}`,
      );
      const text = [
        `Bantay Presyo Basket (${market.name}, ${forecastLabel})`,
        ...lines,
        `Estimated Total: ${formatPhp(totals.forecast)} (${formatSignedPhp(totals.diff)} vs ${latestLabel})`,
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
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px] overscroll-none transition-[opacity,visibility] duration-300 ease-fluid ${
        open ? "opacity-100 visible pointer-events-auto" : "opacity-0 invisible pointer-events-none"
      }`}
      role="dialog"
      aria-modal={open}
      aria-label="Shopping basket drawer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        className={`w-full max-w-md h-full bg-[var(--bg-card)] border-l border-[var(--border)] shadow-2xl flex flex-col transition-transform duration-300 ease-fluid will-change-transform ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] inline-flex items-center justify-center shrink-0">
              <ShoppingBasket className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-[var(--ink)] leading-tight">
                My Basket ({rows.length})
              </h2>
              <p className="text-xs text-[var(--muted)] truncate">
                {market.name} · {forecastLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close basket drawer"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--border)] text-[var(--ink)] hover:bg-[var(--bg-subtle)] transition-all duration-150 ease-fluid active:scale-[0.97] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Totals Banner */}
        {rows.length > 0 && (
          <div className="mx-5 mt-4 rounded-2xl bg-[var(--brand)] text-white p-4 space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-white/80 font-medium">
                Estimated Total ({forecastLabel})
              </span>
              <span className="text-xs font-semibold tabular-nums text-white/90">
                {formatSignedPhp(totals.diff)} ({formatSignedPct(totals.pct)})
              </span>
            </div>
            <p className="text-2xl font-extrabold tabular-nums">
              {formatPhp(totals.forecast)}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/80 tabular-nums pt-1 border-t border-white/15">
              <span>Now ({latestLabel}): {formatPhp(totals.latest)}</span>
              <span title="Expected lowest to highest forecast total">
                Expected low–high: {formatPhp(totals.low)} – {formatPhp(totals.high)}
              </span>
            </div>
          </div>
        )}

        {/* Scrollable Items */}
        <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y px-5 py-4">
          {rows.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-3 py-12">
              <span className="w-14 h-14 rounded-2xl bg-[var(--bg-subtle)] text-[var(--muted)] inline-flex items-center justify-center">
                <ShoppingBasket className="w-7 h-7" aria-hidden="true" />
              </span>
              <div>
                <p className="font-bold text-[var(--ink)]">Your basket is empty</p>
                <p className="text-sm text-[var(--muted)] mt-1">
                  Tap &ldquo;Add to Basket&rdquo; on any food card, or load our sample staple list.
                </p>
              </div>
              <button
                type="button"
                onClick={onResetSample}
                className="min-h-[44px] px-5 rounded-xl bg-[var(--brand)] text-white text-sm font-semibold hover:bg-[var(--brand-hover)] inline-flex items-center gap-2 transition-all duration-150 ease-fluid active:scale-[0.97] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Load Sample Basket
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)] text-[11px] text-[var(--muted)]">
                <span className="font-semibold text-[var(--ink)]">Qty step (kg)</span>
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
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>
              <ul className="divide-y divide-[var(--border)]">
              {rows.map(({ meta, qty, forecastCost, diff }) => {
                const step = meta.unit === "piece" ? 1 : kgStep;
                return (
                  <li key={meta.ticker} className="py-3.5 first:pt-0 space-y-2.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CommodityIcon ticker={meta.ticker} category={meta.category} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--ink)] truncate">
                            {meta.name}
                          </p>
                          <p className="text-xs text-[var(--muted)] tabular-nums">
                            {formatPhp(meta.forecast)} / {meta.unit}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-extrabold tabular-nums text-[var(--ink)]">
                          {formatPhp(forecastCost)}
                        </p>
                        <p
                          className={`text-[11px] tabular-nums font-semibold ${
                            diff > 0
                              ? "text-[var(--up)]"
                              : diff < 0
                                ? "text-[var(--down)]"
                                : "text-[var(--muted)]"
                          }`}
                        >
                          {diff === 0 ? "Same" : formatSignedPhp(diff)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pl-10">
                      <div className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(meta.ticker, Math.max(0, Number((qty - step).toFixed(2))))}
                          aria-label={
                            qty <= step
                              ? `Remove ${meta.name} from basket`
                              : `Decrease quantity of ${meta.name} by ${step} ${meta.unit}`
                          }
                          title={qty <= step ? "Removes item (with Undo)" : `Subtract ${step} ${meta.unit}`}
                          className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-l-xl hover:bg-[var(--bg-subtle)] transition-all duration-150 ease-fluid active:scale-[0.97] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="min-w-[56px] text-center text-xs font-bold tabular-nums text-[var(--ink)] px-1">
                          {qty} {meta.unit === "piece" ? (qty === 1 ? "pc" : "pcs") : meta.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(meta.ticker, Number((qty + step).toFixed(2)))}
                          aria-label={`Increase quantity of ${meta.name}`}
                          className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-r-xl hover:bg-[var(--bg-subtle)] transition-all duration-150 ease-fluid active:scale-[0.97] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(meta.ticker)}
                        aria-label={`Remove ${meta.name} from basket`}
                        className="min-h-[38px] px-2.5 rounded-xl border border-[var(--border)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--up)] hover:bg-[var(--up-soft)] hover:border-[var(--up)]/35 inline-flex items-center gap-1 transition-all duration-150 ease-fluid active:scale-[0.97] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Remove
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="p-4 border-t border-[var(--border)] bg-[var(--bg-surface)] space-y-2.5 pb-safe">
          {rows.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--ink)] hover:bg-[var(--bg-subtle)] inline-flex items-center justify-center gap-1 transition-all duration-150 ease-fluid active:scale-[0.97] cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--down)]" aria-hidden="true" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" /> Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onResetSample}
                className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--ink)] hover:bg-[var(--bg-subtle)] inline-flex items-center justify-center gap-1 transition-all duration-150 ease-fluid active:scale-[0.97] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Sample
              </button>
              <button
                type="button"
                onClick={onClearBasket}
                className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--up)] hover:bg-[var(--up-soft)] hover:border-[var(--up)]/35 inline-flex items-center justify-center gap-1 transition-all duration-150 ease-fluid active:scale-[0.97] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Clear
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              const total = totals.forecast > 0 ? Number(totals.forecast.toFixed(2)) : undefined;
              onClose();
              onOpenBudget(total);
            }}
            className="w-full min-h-[46px] rounded-xl bg-[var(--ink)] text-white text-sm font-bold hover:bg-[#1e312b] active:opacity-95 inline-flex items-center justify-center gap-2 transition-all duration-150 ease-fluid active:scale-[0.97] cursor-pointer"
          >
            <Wallet className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            Check Budget Worth (₱)
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </aside>
    </div>
  );
}
