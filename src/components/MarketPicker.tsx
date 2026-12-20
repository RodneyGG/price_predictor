"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, MapPin, Search, X } from "lucide-react";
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
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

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
    const t = setTimeout(() => searchRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [open]);

  const handleChoose = (marketId: string) => {
    onSelect(marketId);
    setOpen(false);
    setQuery("");
  };

  if (!selected) return null;

  return (
    <div ref={containerRef} className="relative flex-1 sm:flex-initial">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Select wet market. Current: ${selected.name}, ${selected.region}`}
        className="w-full sm:w-64 min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-3 py-1.5 flex items-center justify-between gap-2 text-left hover:border-[var(--brand)]/50 active:opacity-90 transition-colors cursor-pointer"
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
          className={`w-4 h-4 text-[var(--muted)] shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <>
          {/* Mobile backdrop */}
          <div
            className="fixed inset-0 z-40 bg-black/35 sm:hidden"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          <div
            className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl sm:rounded-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 bg-[var(--bg-card)] border border-[var(--border)] shadow-xl flex flex-col max-h-[75vh] sm:max-h-[430px] overflow-hidden"
            role="dialog"
            aria-label="Choose a Philippine wet market"
          >
            <div className="p-3 border-b border-[var(--border)] space-y-2.5">
              <div className="flex items-center justify-between sm:hidden">
                <span className="text-sm font-bold text-[var(--ink)]">
                  Choose Market ({markets.length})
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close market picker"
                  className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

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
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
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
                        className={`min-h-[32px] px-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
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
              className="overflow-y-auto flex-1 p-1.5 divide-y divide-[var(--border)]/50 pb-safe"
            >
              {filtered.length === 0 ? (
                <li className="py-8 text-center text-sm text-[var(--muted)]">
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
                        className={`w-full min-h-[46px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                          active
                            ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                            : "hover:bg-[var(--bg-surface)] text-[var(--ink)]"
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
              )}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
