"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, MapPin, Search, X } from "lucide-react";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import type { Market } from "@/lib/types";

const POPULAR_NAMES = [
  "Bulacan",
  "Metro Manila",
  "Cebu City",
  "Davao City",
  "Baguio City",
  "Iloilo City",
];

interface MarketPickerProps {
  markets: Market[];
  selectedMarketId: string;
  onSelect: (marketId: string) => void;
}

export function MarketPicker({
  markets,
  selectedMarketId,
  onSelect,
}: MarketPickerProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const mobileSheetRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
    const update = () => setIsMobile(window.innerWidth < 640);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useBodyScrollLock(open && isMobile);

  const selected = useMemo(
    () => markets.find((m) => m.geo_id === selectedMarketId) ?? markets[0],
    [markets, selectedMarketId],
  );

  const popularMarkets = useMemo(
    () =>
      POPULAR_NAMES.map((name) =>
        markets.find((m) => m.name.toLowerCase() === name.toLowerCase()),
      ).filter((m): m is Market => Boolean(m)),
    [markets],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return markets;
    return markets.filter(
      (m) =>
        m.name.toLowerCase().includes(needle) ||
        m.region.toLowerCase().includes(needle),
    );
  }, [markets, query]);

  useEffect(() => {
    if (!open) return;

    // Auto-focus search only on desktop so mobile keyboard doesn't shrink the province list
    const t = !isMobile
      ? setTimeout(() => searchRef.current?.focus(), 40)
      : undefined;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (containerRef.current?.contains(target)) return;
      if (mobileSheetRef.current?.contains(target)) return;
      setOpen(false);
    };

    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      if (t) clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [open, isMobile]);

  const handleChoose = (marketId: string) => {
    onSelect(marketId);
    setOpen(false);
    setQuery("");
  };

  if (!selected) return null;

  const renderMarketItems = () =>
    filtered.length === 0 ? (
      <li className="py-10 text-center text-sm text-[var(--muted)]">
        No markets match &ldquo;{query}&rdquo;
      </li>
    ) : (
      filtered.map((m) => {
        const active = m.geo_id === selectedMarketId;
        return (
          <li key={m.geo_id} role="option" aria-selected={active}>
            <button
              type="button"
              onClick={() => handleChoose(m.geo_id)}
              className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition-all duration-150 ease-fluid active:scale-[0.98] cursor-pointer ${
                active
                  ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                  : "hover:bg-[var(--bg-surface)] active:bg-[var(--bg-subtle)] text-[var(--ink)]"
              }`}
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold truncate">
                  {m.name}
                </span>
                <span className="block text-[11px] text-[var(--muted)] truncate">
                  {m.region}
                </span>
              </span>
              {active && (
                <Check className="w-4 h-4 text-[var(--brand)] shrink-0" aria-hidden="true" />
              )}
            </button>
          </li>
        );
      })
    );

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1 sm:flex-initial">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Select wet market. Current: ${selected.name}, ${selected.region}`}
        className="w-full sm:w-56 min-w-0 min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-2.5 sm:px-3 py-1 flex items-center justify-between gap-2 text-left hover:border-[var(--brand)]/50 active:scale-[0.98] transition-all duration-200 ease-fluid cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-[var(--brand)] shrink-0" aria-hidden="true" />
          <span className="min-w-0 leading-tight">
            <span className="block text-sm font-bold text-[var(--ink)] truncate">
              {selected.name}
            </span>
            <span className="block text-[11px] text-[var(--muted)] truncate">
              {selected.region}
            </span>
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--muted)] shrink-0 transition-transform duration-300 ease-fluid ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {/* Desktop Dropdown Popover */}
      <div
        aria-hidden={!open}
        className={`hidden sm:flex flex-col absolute right-0 top-full mt-2 w-80 max-h-[420px] z-50 rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] shadow-xl overflow-hidden origin-top-right transition-all duration-200 ease-fluid ${
          open
            ? "opacity-100 scale-100 translate-y-0 visible pointer-events-auto"
            : "opacity-0 scale-[0.96] -translate-y-1.5 invisible pointer-events-none"
        }`}
        role="dialog"
        aria-label="Choose a Philippine wet market"
      >
          <div className="p-3 border-b border-[var(--border)] space-y-2.5 shrink-0">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search city, province, or region..."
                aria-label="Search wet markets"
                className="w-full min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
            </div>

            {!query.trim() && popularMarkets.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {popularMarkets.map((pm) => {
                  const active = pm.geo_id === selectedMarketId;
                  return (
                    <button
                      key={pm.geo_id}
                      type="button"
                      onClick={() => handleChoose(pm.geo_id)}
                      className={`min-h-[30px] px-2.5 rounded-full text-xs font-semibold transition-all duration-150 ease-fluid active:scale-[0.98] cursor-pointer ${
                        active
                          ? "bg-[var(--brand)] text-white"
                          : "bg-[var(--bg-subtle)] text-[var(--ink)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)]"
                      }`}
                    >
                      {pm.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <ul
            role="listbox"
            aria-label="Wet markets"
            className="overflow-y-auto overscroll-contain flex-1 min-h-0 p-1.5 divide-y divide-[var(--border)]/50"
          >
            {renderMarketItems()}
          </ul>
      </div>

      {/* Mobile Full-Height Bottom Sheet (portaled to document.body to escape header backdrop-blur) */}
      {mounted &&
        createPortal(
          <div
            aria-hidden={!open}
            className={`fixed inset-0 z-[70] bg-black/45 backdrop-blur-[1px] overscroll-none sm:hidden flex items-end transition-[opacity,visibility] duration-300 ease-fluid ${
              open ? "opacity-100 visible pointer-events-auto" : "opacity-0 invisible pointer-events-none"
            }`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div
              ref={mobileSheetRef}
              className={`w-full h-[82dvh] max-h-[85dvh] rounded-t-2xl bg-[var(--bg-card)] border-t border-[var(--border)] shadow-2xl flex flex-col overflow-hidden transition-transform duration-300 ease-fluid will-change-transform ${
                open ? "translate-y-0" : "translate-y-full"
              }`}
              role="dialog"
              aria-modal={open}
              aria-label="Choose a Philippine wet market"
            >
              {/* Drag indicator & Header */}
              <div className="pt-2 px-4 pb-3 border-b border-[var(--border)] space-y-2.5 shrink-0">
                <div className="w-10 h-1 rounded-full bg-[var(--border)] mx-auto" aria-hidden="true" />
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-[var(--ink)] leading-tight">
                      Choose Market
                    </h2>
                    <p className="text-xs text-[var(--muted)]">
                      {filtered.length} of {markets.length} provinces &amp; cities
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close market picker"
                    className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--border)] text-[var(--ink)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Search Input */}
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search city, province, or region..."
                    aria-label="Search wet markets"
                    className="w-full min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
                  />
                </div>

                {/* Horizontally Scrollable Popular Chips */}
                {!query.trim() && popularMarkets.length > 0 && (
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-4 px-4">
                    {popularMarkets.map((pm) => {
                      const active = pm.geo_id === selectedMarketId;
                      return (
                        <button
                          key={pm.geo_id}
                          type="button"
                          onClick={() => handleChoose(pm.geo_id)}
                          className={`min-h-[34px] px-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all duration-150 ease-fluid active:scale-[0.98] cursor-pointer ${
                            active
                              ? "bg-[var(--brand)] text-white"
                              : "bg-[var(--bg-subtle)] text-[var(--ink)] active:bg-[var(--brand-soft)]"
                          }`}
                        >
                          {pm.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Scrollable List of All 109 Markets */}
              <ul
                role="listbox"
                aria-label="Wet markets"
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 divide-y divide-[var(--border)]/50 pb-safe"
              >
                {renderMarketItems()}
              </ul>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
