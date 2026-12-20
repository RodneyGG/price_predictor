"use client";

import { useEffect } from "react";

let lockCount = 0;
let savedScrollY = 0;
let savedStyles: {
  htmlOverflow: string;
  bodyOverflow: string;
  bodyPosition: string;
  bodyTop: string;
  bodyLeft: string;
  bodyRight: string;
  bodyWidth: string;
} | null = null;

/**
 * Reference-counted scroll lock for modals, drawers, and mobile sheets.
 * Uses `position: fixed` on body to stop iOS/Android background bleed-through
 * and restores scroll position instantaneously on close.
 */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked) return;

    const html = document.documentElement;
    const body = document.body;

    if (lockCount === 0) {
      savedScrollY = window.scrollY;
      savedStyles = {
        htmlOverflow: html.style.overflow,
        bodyOverflow: body.style.overflow,
        bodyPosition: body.style.position,
        bodyTop: body.style.top,
        bodyLeft: body.style.left,
        bodyRight: body.style.right,
        bodyWidth: body.style.width,
      };
      html.style.overflow = "hidden";
      body.style.overflow = "hidden";
      body.style.position = "fixed";
      body.style.top = `-${savedScrollY}px`;
      body.style.left = "0";
      body.style.right = "0";
      body.style.width = "100%";
    }
    lockCount += 1;

    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0 && savedStyles) {
        html.style.overflow = savedStyles.htmlOverflow;
        body.style.overflow = savedStyles.bodyOverflow;
        body.style.position = savedStyles.bodyPosition;
        body.style.top = savedStyles.bodyTop;
        body.style.left = savedStyles.bodyLeft;
        body.style.right = savedStyles.bodyRight;
        body.style.width = savedStyles.bodyWidth;
        savedStyles = null;
        window.scrollTo({ top: savedScrollY, left: 0, behavior: "instant" });
      }
    };
  }, [locked]);
}
