"use client";

import type { SVGProps } from "react";

interface PaletteStyle {
  bg: string;
  fg: string;
  accent: string;
}

const CATEGORY_PALETTES: Record<string, PaletteStyle> = {
  Grains: { bg: "#FEF3C7", fg: "#B45309", accent: "#F59E0B" },
  "Meat & Poultry": { bg: "#FFE4E6", fg: "#BE123C", accent: "#FB7185" },
  "Fish & Seafood": { bg: "#E0F2FE", fg: "#0369A1", accent: "#38BDF8" },
  Vegetables: { bg: "#DCFCE7", fg: "#15803D", accent: "#4ADE80" },
  "Fruits & Staples": { bg: "#FFEDD5", fg: "#C2410C", accent: "#FB923C" },
};

const DEFAULT_PALETTE: PaletteStyle = {
  bg: "#E6F2EE",
  fg: "#0F6E56",
  accent: "#34D399",
};

export function getCategoryPalette(category: string): PaletteStyle {
  return CATEGORY_PALETTES[category] ?? DEFAULT_PALETTE;
}

export function BantayPresyoLogo({ className = "w-10 h-10" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="16" fill="#0F6E56" />
      <path
        d="M22 25v-4.5C22 15.806 26.477 12 32 12s10 3.806 10 8.5V25"
        stroke="#FAF8F4"
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      <path
        d="M14.5 26.5a3 3 0 0 1 2.97-2.5h29.06a3 3 0 0 1 2.97 2.5l-3.1 21A5 5 0 0 1 41.45 52h-18.9a5 5 0 0 1-4.95-4.5l-3.1-21Z"
        fill="#FAF8F4"
      />
      <path
        d="M18.5 34h27M20 42h24"
        stroke="#0F6E56"
        strokeOpacity="0.22"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="44" cy="42" r="9.5" fill="#F2B84B" stroke="#0F6E56" strokeWidth="2.5" />
      <path
        d="M40.5 44l2.4-2.4 1.9 1.9 3.2-3.5"
        stroke="#16231F"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SvgBase({
  children,
  className = "w-5 h-5",
  ...props
}: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

function renderCommodityGlyph(ticker: string, category: string, accent: string) {
  const key = ticker.toLowerCase();

  // Rice & grains
  if (key.includes("rice") || key.includes("maize") || category === "Grains") {
    return (
      <SvgBase>
        <path d="M12 21V9" />
        <path d="M12 13c-2.5 0-4.5-1.6-4.5-4 2.5 0 4.5 1.6 4.5 4Z" fill={accent} fillOpacity={0.35} />
        <path d="M12 13c2.5 0 4.5-1.6 4.5-4-2.5 0-4.5 1.6-4.5 4Z" fill={accent} fillOpacity={0.35} />
        <path d="M12 8.5c-2.2 0-3.8-1.4-3.8-3.6 2.2 0 3.8 1.4 3.8 3.6Z" fill={accent} fillOpacity={0.45} />
        <path d="M12 8.5c2.2 0 3.8-1.4 3.8-3.6-2.2 0-3.8 1.4-3.8 3.6Z" fill={accent} fillOpacity={0.45} />
        <path d="M12 17.5c-2.3 0-4.1-1.3-4.3-3.2 2.2.1 4.1 1.3 4.3 3.2Z" />
        <path d="M12 17.5c2.3 0 4.1-1.3 4.3-3.2-2.2.1-4.1 1.3-4.3 3.2Z" />
      </SvgBase>
    );
  }

  // Eggs
  if (key.includes("egg") && !key.includes("eggplant")) {
    return (
      <SvgBase>
        <path
          d="M9.5 19.5c2.7 0 4.5-2.1 4.5-5.1 0-3.1-1.9-6.9-4.5-6.9S5 11.3 5 14.4c0 3 1.8 5.1 4.5 5.1Z"
          fill={accent}
          fillOpacity={0.28}
        />
        <path
          d="M15.6 17.5c2 0 3.4-1.6 3.4-3.8 0-2.3-1.4-5.2-3.4-5.2-.9 0-1.7.6-2.3 1.4"
          fill={accent}
          fillOpacity={0.18}
        />
      </SvgBase>
    );
  }

  // Chicken drumstick
  if (key.includes("chicken")) {
    return (
      <SvgBase>
        <path
          d="M13.5 5.2a5.2 5.2 0 0 1 5.3 5.3c0 2.9-2.2 5.2-5 5.2h-.9l-2.5 2.5a1.5 1.5 0 0 1-2.1-2.1l2.5-2.5v-.9c0-2.8 2.3-7.5 2.7-7.5Z"
          fill={accent}
          fillOpacity={0.32}
        />
        <circle cx="6.2" cy="18.3" r="1.4" />
        <circle cx="8.1" cy="20" r="1.4" />
      </SvgBase>
    );
  }

  // Pork / beef meat cut
  if (key.includes("meat") || key.includes("pork") || key.includes("beef") || category === "Meat & Poultry") {
    return (
      <SvgBase>
        <path
          d="M7.5 6.5c3.5-2.4 9.5-1.6 11.2 2.2 1.7 3.8-1 8.4-4.7 10.3-3.7 1.9-8.8 1.4-9.8-2.6-.7-3 .2-7.8 3.3-9.9Z"
          fill={accent}
          fillOpacity={0.28}
        />
        <circle cx="10.2" cy="11.2" r="2.1" fill="#FFFFFF" />
        <path d="M13.8 14.2c1.1-.6 1.8-1.5 2-2.6" />
      </SvgBase>
    );
  }

  // Crab
  if (key.includes("crab")) {
    return (
      <SvgBase>
        <ellipse cx="12" cy="14" rx="5" ry="3.6" fill={accent} fillOpacity={0.35} />
        <path d="M7.5 12.2C5.2 10.5 4.8 7.8 6.5 6.2c.8-.7 1.8-.3 2 .7" />
        <path d="M16.5 12.2c2.3-1.7 2.7-4.4 1-6-.8-.7-1.8-.3-2 .7" />
        <path d="M7.5 15.5l-2.5 2M16.5 15.5l2.5 2M9 17l-1.5 2.3M15 17l1.5 2.3" />
        <circle cx="10.5" cy="13.2" r="0.6" fill="currentColor" stroke="none" />
        <circle cx="13.5" cy="13.2" r="0.6" fill="currentColor" stroke="none" />
      </SvgBase>
    );
  }

  // Shrimp
  if (key.includes("shrimp")) {
    return (
      <SvgBase>
        <path
          d="M17.5 7.5c-4.5-1.6-10.2.8-11 5.4-.6 3.5 2 6.1 5.2 6.1 1.7 0 3.1-.7 3.8-2"
          fill={accent}
          fillOpacity={0.25}
        />
        <path d="M11 10.2l1.8 3.2M8.2 12.6l2.8 1.5M14.5 17l2.5 1.8M17.5 7.5c1-.7 2-.9 2.8-.6" />
        <circle cx="15.8" cy="8.7" r="0.6" fill="currentColor" stroke="none" />
      </SvgBase>
    );
  }

  // Fish
  if (key.includes("fish") || key.includes("anchov") || category === "Fish & Seafood") {
    return (
      <SvgBase>
        <path
          d="M4.5 12c2.6-3.8 7-5.2 11.5-3.2L19.5 6.5v11L16 15.2C11.5 17.2 7.1 15.8 4.5 12Z"
          fill={accent}
          fillOpacity={0.32}
        />
        <circle cx="9.2" cy="11.2" r="0.8" fill="currentColor" stroke="none" />
        <path d="M12.5 9.2c-.8 1.8-.8 3.8 0 5.6" />
      </SvgBase>
    );
  }

  // Onions, garlic, ginger (bulb aromatics)
  if (key.includes("onion") || key.includes("garlic") || key.includes("ginger")) {
    return (
      <SvgBase>
        <path
          d="M12 6.5c1.5 2.4 6 4.1 6 8.2a6 6 0 0 1-12 0c0-4.1 4.5-5.8 6-8.2Z"
          fill={accent}
          fillOpacity={0.32}
        />
        <path d="M12 6.5V3.5M10.4 4.8L12 3.5l1.6 1.3" />
        <path d="M12 8.2c-1.8 2.2-2.2 5.4-1.4 8.2M12 8.2c1.8 2.2 2.2 5.4 1.4 8.2" strokeOpacity={0.55} />
      </SvgBase>
    );
  }

  // Carrots
  if (key.includes("carrot")) {
    return (
      <SvgBase>
        <path
          d="M15.8 8.2c-2-1.8-4.5-1.2-5.6.5L5 19l10.3-5.2c1.7-1.1 2.3-3.6.5-5.6Z"
          fill={accent}
          fillOpacity={0.35}
        />
        <path d="M15.8 8.2L19 5M14.5 6.8l.4-2.8M17.2 9.5l2.8-.4" />
        <path d="M10.5 11.5l2 2M8.4 14.4l1.4 1.4" strokeOpacity={0.65} />
      </SvgBase>
    );
  }

  // Tomatoes / squash / eggplant / vegetables
  if (key.includes("tomato") || key.includes("squash")) {
    return (
      <SvgBase>
        <circle cx="12" cy="13.5" r="6.3" fill={accent} fillOpacity={0.32} />
        <path d="M12 7.2V4.5M9 7.8c1-1.3 2-1.3 3-.3 1-1 2-1 3 .3" />
      </SvgBase>
    );
  }

  if (key.includes("banana")) {
    return (
      <SvgBase>
        <path
          d="M6.5 16.8c4.5 2.4 10.6-.2 12-6.8.3-1.4-.2-3-1-4-1.2 4.8-5.5 8.1-10.2 8.2-.9 0-1.5 2-.8 2.6Z"
          fill={accent}
          fillOpacity={0.38}
        />
        <path d="M17.5 6l1.2-1.8" />
      </SvgBase>
    );
  }

  if (key.includes("mango") || key.includes("calamansi") || key.includes("coconut") || category === "Fruits & Staples") {
    return (
      <SvgBase>
        <path
          d="M12.5 6.8c3.6 0 6.5 2.7 6.5 6.4 0 4.2-3.1 6.8-7.4 6.8-3.3 0-6.1-2-6.1-5.2 0-4.2 3.1-8 7-8Z"
          fill={accent}
          fillOpacity={0.34}
        />
        <path d="M12 6.8c.2-1.7 1.4-2.8 3.2-2.8-.1 1.6-1.4 2.8-3.2 2.8Z" fill="#15803D" fillOpacity={0.35} />
      </SvgBase>
    );
  }

  // Default leafy vegetable glyph
  return (
    <SvgBase>
      <path
        d="M5.5 18.5c0-6.6 4.4-12.5 13-13 0 8.6-5.9 13-12.5 13H5.5Z"
        fill={accent}
        fillOpacity={0.34}
      />
      <path d="M5.5 18.5L13.5 10.5" />
    </SvgBase>
  );
}

export function CommodityIcon({
  ticker,
  category,
  size = "md",
}: {
  ticker: string;
  category: string;
  size?: "sm" | "md" | "lg";
}) {
  const palette = getCategoryPalette(category);
  const dim =
    size === "sm"
      ? "w-8 h-8 rounded-lg"
      : size === "lg"
        ? "w-12 h-12 rounded-2xl"
        : "w-10 h-10 rounded-xl";
  const innerScale = size === "sm" ? "scale-90" : size === "lg" ? "scale-125" : "scale-100";

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${dim}`}
      style={{ backgroundColor: palette.bg, color: palette.fg }}
      aria-hidden="true"
    >
      <span className={`inline-flex ${innerScale}`}>
        {renderCommodityGlyph(ticker, category, palette.accent)}
      </span>
    </span>
  );
}

export function CategoryIcon({
  category,
  className = "w-4 h-4",
}: {
  category: string;
  className?: string;
}) {
  if (category === "All") {
    return (
      <SvgBase className={className}>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
      </SvgBase>
    );
  }
  const palette = getCategoryPalette(category);
  const mappedTicker =
    category === "Grains"
      ? "rice"
      : category === "Meat & Poultry"
        ? "meat_pork"
        : category === "Fish & Seafood"
          ? "fish_tilapia"
          : category === "Vegetables"
            ? "cabbage"
            : "mangoes";
  return (
    <span className="inline-flex shrink-0" style={{ width: 16, height: 16 }} aria-hidden="true">
      <span className="inline-flex scale-[0.72] origin-center -m-1">
        {renderCommodityGlyph(mappedTicker, category, palette.accent)}
      </span>
    </span>
  );
}
