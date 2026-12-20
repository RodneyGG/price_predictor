"use client";

import type { SVGProps } from "react";

export interface PaletteStyle {
  bg: string;
  fg: string;
  accent: string;
}

const CATEGORY_PALETTES: Record<string, PaletteStyle> = {
  Grains: { bg: "#FEF3C7", fg: "#B45309", accent: "#F59E0B" },
  "Meat, Poultry & Eggs": { bg: "#FFE4E6", fg: "#BE123C", accent: "#FB7185" },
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

export function getItemPalette(ticker: string, category: string): PaletteStyle {
  const k = ticker.toLowerCase();
  if (k === "rice") return { bg: "#FEF3C7", fg: "#B45309", accent: "#F59E0B" };
  if (k.includes("maize") || k.includes("corn")) return { bg: "#FEF9C3", fg: "#A16207", accent: "#EAB308" };
  if (k === "eggs") return { bg: "#FFF7ED", fg: "#C2410C", accent: "#F59E0B" };
  if (k.includes("chicken")) return { bg: "#FFE4E6", fg: "#BE123C", accent: "#FB7185" };
  if (k.includes("meat") || k.includes("pork") || k.includes("beef"))
    return { bg: "#FFE4E6", fg: "#9F1239", accent: "#F43F5E" };
  if (k.includes("crab")) return { bg: "#FFEDD5", fg: "#C2410C", accent: "#F97316" };
  if (k.includes("shrimp")) return { bg: "#FFE4E6", fg: "#E11D48", accent: "#FB7185" };
  if (k.includes("fish") || k.includes("anchov"))
    return { bg: "#E0F2FE", fg: "#0369A1", accent: "#38BDF8" };
  if (k.includes("onion")) return { bg: "#FCE7F3", fg: "#9D174D", accent: "#F472B6" };
  if (k.includes("garlic")) return { bg: "#F5F3FF", fg: "#6D28D9", accent: "#A78BFA" };
  if (k.includes("ginger")) return { bg: "#FEF3C7", fg: "#B45309", accent: "#D97706" };
  if (k.includes("tomato")) return { bg: "#FEE2E2", fg: "#DC2626", accent: "#F87171" };
  if (k.includes("carrot")) return { bg: "#FFEDD5", fg: "#EA580C", accent: "#FB923C" };
  if (k.includes("eggplant")) return { bg: "#F3E8FF", fg: "#7E22CE", accent: "#A855F7" };
  if (k.includes("cabbage")) return { bg: "#DCFCE7", fg: "#15803D", accent: "#4ADE80" };
  if (k.includes("potato")) return { bg: "#FEF9C3", fg: "#854D0E", accent: "#CA8A04" };
  if (k.includes("squash")) return { bg: "#FFEDD5", fg: "#C2410C", accent: "#FB923C" };
  if (k.includes("melon")) return { bg: "#DCFCE7", fg: "#166534", accent: "#22C55E" };
  if (k.includes("gourd") || k.includes("choko"))
    return { bg: "#ECFCCB", fg: "#3F6212", accent: "#84CC16" };
  if (k.includes("banana")) return { bg: "#FEF9C3", fg: "#CA8A04", accent: "#FACC15" };
  if (k.includes("mango")) return { bg: "#FEF3C7", fg: "#D97706", accent: "#FBBF24" };
  if (k.includes("calamansi")) return { bg: "#ECFCCB", fg: "#4D7C0F", accent: "#84CC16" };
  if (k.includes("coconut")) return { bg: "#FEF3C7", fg: "#78350F", accent: "#B45309" };
  if (k.includes("bean") || k.includes("groundnut"))
    return { bg: "#FEF3C7", fg: "#92400E", accent: "#D97706" };
  return getCategoryPalette(category);
}

export function BantayPresyoLogo({ className = "w-9 h-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="bp-logo-grad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#138568" />
          <stop offset="100%" stopColor="#0A5442" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#bp-logo-grad)" />
      <rect x="1.5" y="1.5" width="61" height="61" rx="14.5" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="1.5" />
      <path
        d="M21 25.5v-5C21 15.25 25.92 11 32 11s11 4.25 11 9.5v5"
        stroke="#FAF8F4"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <path
        d="M13 26.5a3.2 3.2 0 0 1 3.16-2.7h31.68a3.2 3.2 0 0 1 3.16 2.7l-3.3 21.8A5.2 5.2 0 0 1 42.56 52.8H21.44a5.2 5.2 0 0 1-5.14-4.5L13 26.5Z"
        fill="#FAF8F4"
      />
      <path
        d="M18 33.5h28M19.5 41.5h25"
        stroke="#0F6E56"
        strokeOpacity="0.2"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="45" cy="43" r="10.5" fill="#F5B73B" stroke="#0C604B" strokeWidth="2.6" />
      <path
        d="M40.6 45.4l3-3 2.1 2.1 3.8-4.2"
        stroke="#16231F"
        strokeWidth="2.4"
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

  // Rice: steaming bowl with subtle grains
  if (key === "rice") {
    return (
      <SvgBase>
        <path d="M5 12h14a7 7 0 0 1-14 0Z" fill={accent} fillOpacity={0.32} />
        <path d="M6.8 12c.4-2.1 2.4-3.5 5.2-3.5s4.8 1.4 5.2 3.5" fill="#FFFFFF" fillOpacity={0.7} />
        <path d="M9.5 6c0-.8.5-1.2.5-2M12 5.8c0-.8.5-1.2.5-2M14.5 6c0-.8.5-1.2.5-2" strokeOpacity={0.75} />
        <path d="M8.5 19h7" />
      </SvgBase>
    );
  }

  // Maize / Corn: cob with leafy husk
  if (key.includes("maize") || key.includes("corn") || category === "Grains") {
    return (
      <SvgBase>
        <path
          d="M12 4.5c2.2 0 3.8 2.7 3.8 6.8 0 3-1 5.6-3.8 7.7-2.8-2.1-3.8-4.7-3.8-7.7 0-4.1 1.6-6.8 3.8-6.8Z"
          fill={accent}
          fillOpacity={0.38}
        />
        <path d="M8.6 11h6.8M9 8h6M9.3 14h5.4" strokeOpacity={0.45} />
        <path d="M12 19c-2.6-.3-5-2.1-5.6-5.2 2 .8 3.7 2.4 4.7 4.4M12 19c2.6-.3 5-2.1 5.6-5.2-2 .8-3.7 2.4-4.7 4.4" fill="#15803D" fillOpacity={0.28} />
      </SvgBase>
    );
  }

  // Eggs: pair of farm eggs with subtle yolk accent
  if (key.includes("egg") && !key.includes("eggplant")) {
    return (
      <SvgBase>
        <path
          d="M9.4 19.2c2.7 0 4.5-2.1 4.5-5s-1.9-6.9-4.5-6.9S4.9 11.3 4.9 14.2c0 2.9 1.8 5 4.5 5Z"
          fill={accent}
          fillOpacity={0.26}
        />
        <circle cx="9.4" cy="14.7" r="2" fill={accent} fillOpacity={0.6} stroke="none" />
        <path
          d="M15.8 17.5c2 0 3.3-1.5 3.3-3.7s-1.4-5.1-3.3-5.1c-.9 0-1.7.6-2.3 1.5"
          fill="#FFFFFF"
          fillOpacity={0.65}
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
          fillOpacity={0.34}
        />
        <circle cx="6.2" cy="18.3" r="1.4" fill="#FFFFFF" />
        <circle cx="8.1" cy="20" r="1.4" fill="#FFFFFF" />
      </SvgBase>
    );
  }

  // Pork / Beef butcher cut
  if (key.includes("meat") || key.includes("pork") || key.includes("beef") || category === "Meat, Poultry & Eggs") {
    return (
      <SvgBase>
        <path
          d="M7.5 6.5c3.5-2.4 9.5-1.6 11.2 2.2 1.7 3.8-1 8.4-4.7 10.3-3.7 1.9-8.8 1.4-9.8-2.6-.7-3 .2-7.8 3.3-9.9Z"
          fill={accent}
          fillOpacity={0.3}
        />
        <circle cx="10.2" cy="11.2" r="2.2" fill="#FFFFFF" />
        <path d="M13.6 14.4c1.2-.7 1.9-1.6 2.1-2.8" strokeOpacity={0.7} />
      </SvgBase>
    );
  }

  // Crab
  if (key.includes("crab")) {
    return (
      <SvgBase>
        <ellipse cx="12" cy="14" rx="5" ry="3.6" fill={accent} fillOpacity={0.38} />
        <path d="M7.5 12.2C5.2 10.5 4.8 7.8 6.5 6.2c.8-.7 1.8-.3 2 .7" />
        <path d="M16.5 12.2c2.3-1.7 2.7-4.4 1-6-.8-.7-1.8-.3-2 .7" />
        <path d="M7.5 15.5l-2.5 2M16.5 15.5l2.5 2M9 17l-1.5 2.3M15 17l1.5 2.3" />
        <circle cx="10.5" cy="13.2" r="0.7" fill="currentColor" stroke="none" />
        <circle cx="13.5" cy="13.2" r="0.7" fill="currentColor" stroke="none" />
      </SvgBase>
    );
  }

  // Tiger Shrimp
  if (key.includes("shrimp")) {
    return (
      <SvgBase>
        <path
          d="M17.5 7.5c-4.5-1.6-10.2.8-11 5.4-.6 3.5 2 6.1 5.2 6.1 1.7 0 3.1-.7 3.8-2"
          fill={accent}
          fillOpacity={0.28}
        />
        <path d="M11 10.2l1.8 3.2M8.2 12.6l2.8 1.5M14.5 17l2.5 1.8M17.5 7.5c1-.7 2-.9 2.8-.6" />
        <circle cx="15.8" cy="8.7" r="0.7" fill="currentColor" stroke="none" />
      </SvgBase>
    );
  }

  // Fish / Anchovies
  if (key.includes("fish") || key.includes("anchov") || category === "Fish & Seafood") {
    return (
      <SvgBase>
        <path
          d="M4.2 12c2.7-3.9 7.1-5.3 11.7-3.2L19.8 6.4v11.2l-3.9-2.4C11.3 17.3 6.9 15.9 4.2 12Z"
          fill={accent}
          fillOpacity={0.34}
        />
        <circle cx="8.9" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
        <path d="M12.4 9.1c-.8 1.9-.8 3.9 0 5.8" strokeOpacity={0.75} />
      </SvgBase>
    );
  }

  // Red Onions
  if (key.includes("onion")) {
    return (
      <SvgBase>
        <path
          d="M12 6.5c1.6 2.4 6 4.1 6 8.2a6 6 0 0 1-12 0c0-4.1 4.4-5.8 6-8.2Z"
          fill={accent}
          fillOpacity={0.34}
        />
        <path d="M12 6.5V3.5M10.4 4.8L12 3.5l1.6 1.3" />
        <path d="M12 8.2c-1.8 2.2-2.2 5.4-1.4 8.2M12 8.2c1.8 2.2 2.2 5.4 1.4 8.2" strokeOpacity={0.55} />
      </SvgBase>
    );
  }

  // Garlic bulb with cloves
  if (key.includes("garlic")) {
    return (
      <SvgBase>
        <path d="M12 5c.9 2.2 5.6 3.9 5.6 8.2 0 3.3-2.5 5.8-5.6 5.8s-5.6-2.5-5.6-5.8C6.4 8.9 11.1 7.2 12 5Z" fill={accent} fillOpacity={0.28} />
        <path d="M12 5V3.2M12 10.2v8.8M9.3 12c-.4 2.4 0 4.8 1.2 6.3M14.7 12c.4 2.4 0 4.8-1.2 6.3" strokeOpacity={0.65} />
      </SvgBase>
    );
  }

  // Ginger root
  if (key.includes("ginger")) {
    return (
      <SvgBase>
        <path
          d="M5.5 14.5c0-2 1.6-3.2 3.5-3.2.4-2.2 2.1-3.8 4.2-3.8 1.8 0 3.2 1.1 3.7 2.8 1.3.3 2.1 1.4 2.1 2.7 0 2.5-2.6 4.5-6.2 4.5-3.9 0-7.3-1-7.3-3Z"
          fill={accent}
          fillOpacity={0.35}
        />
        <path d="M11 11.5c1.2.4 2.2 1.2 2.8 2.3" strokeOpacity={0.6} />
      </SvgBase>
    );
  }

  // Eggplant (talong)
  if (key.includes("eggplant")) {
    return (
      <SvgBase>
        <path
          d="M15.8 6.8c2.2 1.6 1.8 5.2-.4 8.4-2.2 3.2-6 5.2-8.2 3.6-2.2-1.6-1.3-4.9 1-7.3 2.1-2.2 5.4-6.3 7.6-4.7Z"
          fill={accent}
          fillOpacity={0.34}
        />
        <path d="M15 6.8c1-1.3 2.3-2 3.5-2.3M13.5 6.6c1-.2 2.2.2 3 1.2" stroke="#15803D" />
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
          fillOpacity={0.38}
        />
        <path d="M15.8 8.2L19 5M14.5 6.8l.4-2.8M17.2 9.5l2.8-.4" stroke="#15803D" />
        <path d="M10.5 11.5l2 2M8.4 14.4l1.4 1.4" strokeOpacity={0.65} />
      </SvgBase>
    );
  }

  // Tomatoes
  if (key.includes("tomato")) {
    return (
      <SvgBase>
        <circle cx="12" cy="13.5" r="6.3" fill={accent} fillOpacity={0.34} />
        <path d="M12 7.2V4.5M9 7.8c1-1.3 2-1.3 3-.3 1-1 2-1 3 .3" stroke="#15803D" />
        <path d="M8.8 12.2a3.6 3.6 0 0 1 2.2-2.2" stroke="#FFFFFF" strokeOpacity={0.85} />
      </SvgBase>
    );
  }

  // Squashes (kalabasa)
  if (key.includes("squash")) {
    return (
      <SvgBase>
        <ellipse cx="12" cy="13.8" rx="6.8" ry="5.2" fill={accent} fillOpacity={0.34} />
        <ellipse cx="12" cy="13.8" rx="3" ry="5.2" strokeOpacity={0.55} />
        <path d="M12 8.6V5.5c0-.8.7-1.5 1.5-1.5" stroke="#15803D" />
      </SvgBase>
    );
  }

  // Cabbage (layered round head)
  if (key.includes("cabbage")) {
    return (
      <SvgBase>
        <circle cx="12" cy="12.5" r="6.8" fill={accent} fillOpacity={0.3} />
        <path d="M6.8 10.5c2.2 1.2 4.6 1.1 6.5-.3M8.2 16.8c2.2-2.4 5.4-3 8.8-1.5M12 5.7c1.6 2 2 4.5 1.3 7.2" strokeOpacity={0.65} />
      </SvgBase>
    );
  }

  // Potatoes
  if (key.includes("potato")) {
    return (
      <SvgBase>
        <path
          d="M6.2 13.8c-.3-3.2 2.4-6.3 6.2-6.3 3.9 0 6.2 2.6 5.6 5.8-.5 2.9-3.3 4.9-6.6 4.7-3.1-.1-4.9-1.8-5.2-4.2Z"
          fill={accent}
          fillOpacity={0.34}
        />
        <circle cx="10.2" cy="11.6" r="0.7" fill="currentColor" stroke="none" />
        <circle cx="14.2" cy="13.6" r="0.7" fill="currentColor" stroke="none" />
        <circle cx="11.4" cy="15.2" r="0.6" fill="currentColor" stroke="none" />
      </SvgBase>
    );
  }

  // Bitter melon (ampalaya)
  if (key.includes("melon")) {
    return (
      <SvgBase>
        <path
          d="M7.5 17.5c-2.2-2.2-1.2-6.6 2.2-10s7.8-4.4 10-2.2c2.2 2.2 1.2 6.6-2.2 10s-7.8 4.4-10 2.2Z"
          fill={accent}
          fillOpacity={0.32}
        />
        <path d="M9.5 12.5l2 2M12.5 9.5l2 2" strokeOpacity={0.6} />
      </SvgBase>
    );
  }

  // Bottle gourd (upo) / Choko (sayote)
  if (key.includes("gourd") || key.includes("choko")) {
    return (
      <SvgBase>
        <path
          d="M12 5.2c1.8 0 2.8 1.5 3.1 3.4.3 2 2.4 3.4 2.4 6a5.5 5.5 0 0 1-11 0c0-2.6 2.1-4 2.4-6 .3-1.9 1.3-3.4 3.1-3.4Z"
          fill={accent}
          fillOpacity={0.34}
        />
        <path d="M12 5.2V3.3" strokeOpacity={0.75} />
      </SvgBase>
    );
  }

  // Bananas
  if (key.includes("banana")) {
    return (
      <SvgBase>
        <path
          d="M6.2 16.8c4.6 2.4 10.8-.2 12.2-6.8.3-1.4-.2-3-1-4-1.2 4.8-5.6 8.1-10.4 8.2-.9 0-1.5 2-.8 2.6Z"
          fill={accent}
          fillOpacity={0.42}
        />
        <path d="M17.4 6l1.3-1.8" strokeOpacity={0.8} />
      </SvgBase>
    );
  }

  // Calamansi citrus half
  if (key.includes("calamansi")) {
    return (
      <SvgBase>
        <circle cx="12" cy="12" r="6.8" fill={accent} fillOpacity={0.36} />
        <circle cx="12" cy="12" r="4.2" strokeOpacity={0.45} />
        <path d="M12 7.8v8.4M7.8 12h8.4M9 9l6 6M15 9l-6 6" strokeOpacity={0.45} />
      </SvgBase>
    );
  }

  // Coconut (halved buko)
  if (key.includes("coconut")) {
    return (
      <SvgBase>
        <circle cx="12" cy="12.5" r="6.8" fill={accent} fillOpacity={0.32} />
        <circle cx="12" cy="12.5" r="4.6" fill="#FFFFFF" strokeOpacity={0.7} />
        <path d="M10.5 11.2a2.2 2.2 0 0 1 3 0" strokeOpacity={0.45} />
      </SvgBase>
    );
  }

  // Mung beans / Groundnuts
  if (key.includes("bean") || key.includes("groundnut")) {
    return (
      <SvgBase>
        <path
          d="M8.5 17.5a3.2 3.2 0 0 1-2-5.2c1.2-1.2 1.8-2.8 2.2-4.2a3.3 3.3 0 0 1 6.3 1.4c-.3 1.5.1 3.1 1.2 4.3a3.2 3.2 0 0 1-4.5 4.5c-1-.9-2.2-1.1-3.2-.8Z"
          fill={accent}
          fillOpacity={0.34}
        />
        <circle cx="11.8" cy="9.2" r="1" fill="currentColor" stroke="none" opacity={0.45} />
        <circle cx="13" cy="15.2" r="1" fill="currentColor" stroke="none" opacity={0.45} />
      </SvgBase>
    );
  }

  // Mangoes & default tropical fruit
  if (key.includes("mango") || category === "Fruits & Staples") {
    return (
      <SvgBase>
        <path
          d="M12.5 6.8c3.6 0 6.5 2.7 6.5 6.4 0 4.2-3.1 6.8-7.4 6.8-3.3 0-6.1-2-6.1-5.2 0-4.2 3.1-8 7-8Z"
          fill={accent}
          fillOpacity={0.38}
        />
        <path d="M12 6.8c.2-1.7 1.4-2.8 3.2-2.8-.1 1.6-1.4 2.8-3.2 2.8Z" fill="#15803D" fillOpacity={0.42} stroke="#15803D" />
      </SvgBase>
    );
  }

  // Default leafy vegetable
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
  const palette = getItemPalette(ticker, category);
  const dim =
    size === "sm"
      ? "w-8 h-8 rounded-lg"
      : size === "lg"
        ? "w-12 h-12 rounded-2xl"
        : "w-10 h-10 rounded-xl";
  const innerScale = size === "sm" ? "scale-90" : size === "lg" ? "scale-125" : "scale-100";

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ring-1 ring-inset ring-black/6 ${dim}`}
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
      : category === "Meat, Poultry & Eggs"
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
