"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface AnchoredPosition {
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  maxHeight: number;
  placement: "bottom" | "top";
}

/**
 * Positions a floating panel (rendered in a portal with `position: fixed`) next to its trigger.
 * Opens downward, flips upward when there is more room above, and follows scroll/resize so it
 * never gets clipped by cards, tables or modals with overflow.
 */
export function useAnchoredPosition(open: boolean, anchor: React.RefObject<HTMLElement | null>, preferredHeight: number, panelWidth?: number, gap = 6): AnchoredPosition | null {
  const [pos, setPos] = useState<AnchoredPosition | null>(null);

  const update = useCallback(() => {
    const el = anchor.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const below = vh - r.bottom - gap - 8;
    const above = r.top - gap - 8;
    const placement = below >= Math.min(preferredHeight, 260) || below >= above ? "bottom" : "top";
    const maxHeight = Math.max(140, Math.min(preferredHeight, placement === "bottom" ? below : above));
    const width = Math.max(panelWidth ?? 0, r.width);
    const left = Math.max(8, Math.min(r.left, vw - 8 - width));
    setPos(
      placement === "bottom"
        ? { top: r.bottom + gap, left, minWidth: r.width, maxHeight, placement }
        : { bottom: vh - r.top + gap, left, minWidth: r.width, maxHeight, placement },
    );
  }, [anchor, preferredHeight, panelWidth, gap]);

  useLayoutEffect(() => {
    if (open) update();
    else setPos(null);
  }, [open, update]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, update]);

  return pos;
}

/** Closes a popover when the pointer goes down outside every given element. */
export function useDismiss(open: boolean, refs: Array<React.RefObject<HTMLElement | null>>, onDismiss: () => void) {
  const latest = useRef(onDismiss);
  latest.current = onDismiss;
  const refsRef = useRef(refs);
  refsRef.current = refs;

  useEffect(() => {
    if (!open) return;
    const handler = (e: PointerEvent) => {
      const target = e.target as Node;
      if (refsRef.current.some((r) => r.current?.contains(target))) return;
      latest.current();
    };
    document.addEventListener("pointerdown", handler);
    return () => document.removeEventListener("pointerdown", handler);
  }, [open]);
}

/** Inline style for a fixed-position panel from an AnchoredPosition. */
export function anchoredStyle(pos: AnchoredPosition, width?: number): React.CSSProperties {
  return {
    position: "fixed",
    top: pos.top,
    bottom: pos.bottom,
    left: pos.left,
    minWidth: width ? undefined : pos.minWidth,
    width,
    maxWidth: `calc(100vw - ${pos.left + 8}px)`,
  };
}
