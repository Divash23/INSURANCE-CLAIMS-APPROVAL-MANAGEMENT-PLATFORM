"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { anchoredStyle, useAnchoredPosition, useDismiss } from "./popover";
import { cn, controlClasses, pickAria, syntheticChange } from "./utils";

/** Calendar dates are plain year/month/day values (month 0–11); values travel as "YYYY-MM-DD". */
interface Ymd {
  y: number;
  m: number;
  d: number;
}

const pad = (n: number) => String(n).padStart(2, "0");
const toKey = ({ y, m, d }: Ymd) => `${y}-${pad(m + 1)}-${pad(d)}`;
const fromDate = (dt: Date): Ymd => ({ y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate() });
const today = () => fromDate(new Date());
const addDays = (a: Ymd, n: number) => fromDate(new Date(a.y, a.m, a.d + n));
function addMonths(a: Ymd, n: number): Ymd {
  const last = new Date(a.y, a.m + n + 1, 0).getDate();
  return fromDate(new Date(a.y, a.m + n, Math.min(a.d, last)));
}
function parseKey(v: unknown): Ymd | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof v === "string" ? v : "");
  return match ? { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) } : null;
}
const formatLong = (a: Ymd) => new Date(a.y, a.m, a.d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const MONTHS = Array.from({ length: 12 }, (_, m) => new Date(2000, m, 1).toLocaleDateString("en-IN", { month: "short" }));
const MONTH_TITLE = (a: Ymd) => new Date(a.y, a.m, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

type View = "days" | "months" | "years";
const PANEL_WIDTH = 296;

export interface DatePickerProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  invalid?: boolean;
  placeholder?: string;
  className?: string;
  /** aria-* / data-* attributes forwarded to the trigger. */
  attrs?: Record<string, unknown>;
}

export function DatePicker({ id, name, value, onChange, min, max, disabled, invalid, placeholder = "Select date", className, attrs }: DatePickerProps) {
  const selected = parseKey(value);
  const minKey = parseKey(min) ? (min as string) : undefined;
  const maxKey = parseKey(max) ? (max as string) : undefined;
  const outOfRange = (k: string) => Boolean((minKey && k < minKey) || (maxKey && k > maxKey));
  const clampToRange = (a: Ymd): Ymd => (minKey && toKey(a) < minKey ? parseKey(minKey)! : maxKey && toKey(a) > maxKey ? parseKey(maxKey)! : a);

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("days");
  const [focus, setFocus] = useState<Ymd>(() => selected ?? today());
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const pos = useAnchoredPosition(open, triggerRef, 380, PANEL_WIDTH);

  const close = (returnFocus = true) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };
  useDismiss(open, [triggerRef, panelRef], () => setOpen(false));

  const openPanel = () => {
    if (disabled) return;
    setFocus(selected ?? clampToRange(today()));
    setView("days");
    setOpen(true);
  };

  const pick = (a: Ymd) => {
    const key = toKey(a);
    if (outOfRange(key)) return;
    if (key !== value) onChange(key);
    close();
  };

  // Keep DOM focus on the focused day while the grid is shown.
  useEffect(() => {
    if (!open || !pos || view !== "days") return;
    panelRef.current?.querySelector<HTMLButtonElement>(`[data-day="${toKey(focus)}"]`)?.focus({ preventScroll: true });
  }, [open, pos, view, focus]);

  const onGridKey = (e: React.KeyboardEvent) => {
    const moves: Record<string, () => Ymd> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focus, e.shiftKey ? 12 : 1),
      Home: () => addDays(focus, -new Date(focus.y, focus.m, focus.d).getDay()),
      End: () => addDays(focus, 6 - new Date(focus.y, focus.m, focus.d).getDay()),
    };
    if (moves[e.key]) {
      e.preventDefault();
      setFocus(moves[e.key]());
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(focus);
    }
  };

  // Escape closes; Tab stays inside the panel while it is open.
  const onPanelKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation(); // keep an enclosing modal open
      close();
    } else if (e.key === "Tab" && panelRef.current) {
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>("button:not([disabled])")).filter((el) => el.tabIndex !== -1);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  // ---- day grid (6 weeks, Sunday first) ----
  const firstOfMonth = new Date(focus.y, focus.m, 1);
  const gridStart = addDays({ y: focus.y, m: focus.m, d: 1 }, -firstOfMonth.getDay());
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const todayKey = toKey(today());
  const selectedKey = selected ? toKey(selected) : "";
  const yearBlockStart = focus.y - (focus.y % 12);

  const headerLabel = view === "days" ? MONTH_TITLE(focus) : view === "months" ? String(focus.y) : `${yearBlockStart} – ${yearBlockStart + 11}`;
  const step = (dir: 1 | -1) => setFocus((f) => (view === "days" ? addMonths(f, dir) : view === "months" ? addMonths(f, dir * 12) : addMonths(f, dir * 144)));
  const stepLabel = view === "days" ? "month" : view === "months" ? "year" : "12 years";

  const navBtn = "flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text";
  const cellBtn = "flex items-center justify-center rounded-lg text-sm transition-colors";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        {...attrs}
        onClick={() => (open ? setOpen(false) : openPanel())}
        onKeyDown={(e) => {
          if ((e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") && !open) {
            e.preventDefault();
            openPanel();
          }
        }}
        className={cn(controlClasses(className), "flex items-center gap-2 text-left", open && "border-primary ring-[3px] ring-[var(--ring)]", invalid && "border-danger", className)}
      >
        <CalendarDays aria-hidden className="h-4 w-4 shrink-0 text-muted" />
        <span className={cn("tabular min-w-0 flex-1 truncate", !selected && "text-muted/80")}>{selected ? formatLong(selected) : placeholder}</span>
      </button>
      {name && <input type="hidden" name={name} value={value} />}

      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-labelledby={titleId}
            style={anchoredStyle(pos, PANEL_WIDTH)}
            className={cn("animate-pop-in z-[60] rounded-xl border border-border bg-surface p-3 text-text shadow-lg", pos.placement === "top" && "origin-bottom")}
            onKeyDown={onPanelKey}
          >
            <div className="mb-2 flex items-center justify-between gap-1">
              <button type="button" className={navBtn} onClick={() => step(-1)} aria-label={`Previous ${stepLabel}`}>
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                id={titleId}
                onClick={() => setView(view === "days" ? "months" : view === "months" ? "years" : "days")}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold transition-colors hover:bg-surface-2"
                aria-label={view === "years" ? "Back to days" : `${headerLabel}, choose ${view === "days" ? "month" : "year"}`}
              >
                {headerLabel}
                <ChevronDown aria-hidden className={cn("h-3.5 w-3.5 text-muted transition-transform", view !== "days" && "rotate-180")} />
              </button>
              <button type="button" className={navBtn} onClick={() => step(1)} aria-label={`Next ${stepLabel}`}>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {view === "days" && (
              <div role="grid" aria-labelledby={titleId} onKeyDown={onGridKey}>
                <div role="row" className="mb-1 grid grid-cols-7">
                  {WEEKDAYS.map((w) => (
                    <span key={w} role="columnheader" className="py-1 text-center text-[11px] font-medium text-muted">
                      {w}
                    </span>
                  ))}
                </div>
                {Array.from({ length: 6 }, (_, week) => (
                  <div role="row" key={week} className="grid grid-cols-7 gap-y-0.5">
                    {days.slice(week * 7, week * 7 + 7).map((day) => {
                      const key = toKey(day);
                      const inMonth = day.m === focus.m;
                      const isSelected = key === selectedKey;
                      const isToday = key === todayKey;
                      const isFocus = key === toKey(focus);
                      const blocked = outOfRange(key);
                      return (
                        <span role="gridcell" key={key} aria-selected={isSelected || undefined} className="flex justify-center">
                          <button
                            type="button"
                            data-day={key}
                            tabIndex={isFocus ? 0 : -1}
                            disabled={blocked}
                            aria-current={isToday ? "date" : undefined}
                            aria-label={formatLong(day)}
                            onClick={() => pick(day)}
                            className={cn(
                              cellBtn,
                              "tabular h-9 w-9",
                              isSelected
                                ? "bg-primary font-semibold text-primary-fg shadow-sm"
                                : isToday
                                  ? "font-semibold text-primary ring-1 ring-inset ring-primary/35 hover:bg-primary-soft"
                                  : inMonth
                                    ? "text-text hover:bg-surface-2"
                                    : "text-muted/55 hover:bg-surface-2",
                              blocked && "cursor-not-allowed opacity-30 hover:bg-transparent",
                            )}
                          >
                            {day.d}
                          </button>
                        </span>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            {view === "months" && (
              <div className="grid grid-cols-3 gap-1.5 py-1">
                {MONTHS.map((label, m) => {
                  const isCurrent = selected?.y === focus.y && selected?.m === m;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        setFocus((f) => addMonths(f, m - f.m));
                        setView("days");
                      }}
                      className={cn(cellBtn, "h-11", isCurrent ? "bg-primary font-semibold text-primary-fg" : m === focus.m ? "bg-surface-2 font-medium" : "hover:bg-surface-2")}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            {view === "years" && (
              <div className="grid grid-cols-3 gap-1.5 py-1">
                {Array.from({ length: 12 }, (_, i) => yearBlockStart + i).map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => {
                      setFocus((f) => addMonths(f, (y - f.y) * 12));
                      setView("months");
                    }}
                    className={cn(cellBtn, "tabular h-11", selected?.y === y ? "bg-primary font-semibold text-primary-fg" : y === focus.y ? "bg-surface-2 font-medium" : "hover:bg-surface-2")}
                  >
                    {y}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-2 flex items-center justify-between border-t border-border pt-2.5">
              <button
                type="button"
                onClick={() => {
                  if (value) onChange("");
                  close();
                }}
                disabled={!value}
                className="rounded-md px-2 py-1 text-[13px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-40"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => pick(today())}
                disabled={outOfRange(todayKey)}
                className="rounded-md px-2 py-1 text-[13px] font-medium text-primary transition-colors hover:bg-primary-soft disabled:pointer-events-none disabled:opacity-40"
              >
                Today
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Adapter so `<Input type="date" value onChange={(e) => e.target.value}>` renders the custom picker. */
export function DateInput({ className, invalid, value, onChange, min, max, disabled, id, name, placeholder, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return (
    <DatePicker
      id={id}
      name={name}
      value={typeof value === "string" ? value : value === undefined || value === null ? "" : String(value)}
      onChange={(v) => onChange?.(syntheticChange<HTMLInputElement>(v, name))}
      min={typeof min === "string" ? min : undefined}
      max={typeof max === "string" ? max : undefined}
      disabled={disabled}
      invalid={invalid || rest["aria-invalid"] === true || rest["aria-invalid"] === "true"}
      placeholder={placeholder}
      className={className}
      attrs={pickAria(rest)}
    />
  );
}
