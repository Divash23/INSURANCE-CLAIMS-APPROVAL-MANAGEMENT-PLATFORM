"use client";

import { Children, forwardRef, isValidElement, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { anchoredStyle, useAnchoredPosition, useDismiss } from "./popover";
import { cn, controlClasses, pickAria, syntheticChange } from "./utils";

interface SelectOption {
  value: string;
  label: React.ReactNode;
  text: string;
  disabled: boolean;
}

function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: React.ReactNode }).children);
  return "";
}

/** Reads `<option>` children (also inside fragments/arrays), so call sites keep native-select markup. */
function readOptions(children: React.ReactNode): SelectOption[] {
  const out: SelectOption[] = [];
  const walk = (nodes: React.ReactNode) => {
    Children.forEach(nodes, (child) => {
      if (!isValidElement(child)) return;
      const props = child.props as React.OptionHTMLAttributes<HTMLOptionElement> & { children?: React.ReactNode };
      if (child.type === "option") {
        const text = textOf(props.children);
        out.push({ value: props.value === undefined ? text : String(props.value), label: props.children, text, disabled: Boolean(props.disabled) });
      } else {
        walk(props.children);
      }
    });
  };
  walk(children);
  return out;
}

export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean };

/**
 * Drop-in replacement for a native <select>: same props and `<option>` children, `onChange(e)` with
 * `e.target.value`. Renders a styled listbox in a portal (never clipped), flips above the trigger when
 * space is short, and supports the WAI-ARIA combobox keyboard model with type-ahead.
 */
export const Select = forwardRef<HTMLButtonElement, SelectProps>(function Select({ className, invalid, children, value, defaultValue, onChange, disabled, id, name, ...rest }, ref) {
  const options = useMemo(() => readOptions(children), [children]);
  const [inner, setInner] = useState(String(defaultValue ?? options[0]?.value ?? ""));
  const current = value !== undefined && value !== null ? String(value) : inner;
  const selectedIndex = options.findIndex((o) => o.value === current);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  useImperativeHandle(ref, () => triggerRef.current as HTMLButtonElement);

  const autoId = useId();
  const triggerId = id ?? `${autoId}-trigger`;
  const listId = `${autoId}-list`;
  const pos = useAnchoredPosition(open, triggerRef, 300);
  useDismiss(open, [triggerRef, listRef], () => setOpen(false));

  const nextEnabled = (start: number, dir: 1 | -1): number => {
    const n = options.length;
    for (let step = 1; step <= n; step++) {
      const i = (((start + dir * step) % n) + n) % n;
      if (!options[i].disabled) return i;
    }
    return -1;
  };

  const openList = () => {
    if (disabled || !options.length) return;
    setActive(selectedIndex >= 0 ? selectedIndex : nextEnabled(-1, 1));
    setOpen(true);
  };

  const commit = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    if (value === undefined) setInner(o.value);
    if (o.value !== current) onChange?.(syntheticChange<HTMLSelectElement>(o.value, name));
    setOpen(false);
    triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open || active < 0) return;
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, pos]);

  const typeAhead = (key: string) => {
    const now = Date.now();
    typed.current = { text: now - typed.current.at > 600 ? key : typed.current.text + key, at: now };
    const q = typed.current.text.toLowerCase();
    const from = open ? active : selectedIndex;
    const order = options.map((_, k) => (from + 1 + k) % options.length);
    const hit = order.find((i) => !options[i].disabled && options[i].text.toLowerCase().startsWith(q)) ?? order.find((i) => !options[i].disabled && options[i].text.toLowerCase().startsWith(key.toLowerCase()));
    if (hit === undefined) return;
    if (!open) {
      setActive(hit);
      setOpen(true);
    } else setActive(hit);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    switch (e.key) {
      case "ArrowDown":
      case "ArrowUp":
        e.preventDefault();
        if (!open) openList();
        else setActive((a) => nextEnabled(a < 0 ? (e.key === "ArrowDown" ? -1 : options.length) : a, e.key === "ArrowDown" ? 1 : -1));
        break;
      case "Home":
      case "End":
        if (open) {
          e.preventDefault();
          setActive(e.key === "Home" ? nextEnabled(-1, 1) : nextEnabled(options.length, -1));
        }
        break;
      case "Enter":
      case " ":
        if (e.key === " " && open && Date.now() - typed.current.at < 600) {
          e.preventDefault();
          typeAhead(" ");
          break;
        }
        e.preventDefault();
        if (open) {
          if (active >= 0) commit(active);
        } else openList();
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          e.stopPropagation(); // keep an enclosing modal open
          setOpen(false);
        }
        break;
      case "Tab":
        if (open) setOpen(false);
        break;
      default:
        if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) typeAhead(e.key);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={triggerId}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        {...pickAria(rest)}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={cn(
          controlClasses(className),
          "flex items-center gap-2 text-left",
          open && "border-primary ring-[3px] ring-[var(--ring)]",
          invalid && "border-danger",
          className,
        )}
      >
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-muted")}>{selected ? selected.label : "Select…"}</span>
        <ChevronDown aria-hidden className={cn("-mr-0.5 h-4 w-4 shrink-0 text-muted transition-transform duration-150", open && "rotate-180")} />
      </button>
      {name && <input type="hidden" name={name} value={current} />}
      {open &&
        pos &&
        createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-labelledby={triggerId}
            style={{ ...anchoredStyle(pos), maxHeight: pos.maxHeight }}
            className={cn("animate-pop-in z-[60] overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface p-1 text-sm shadow-lg", pos.placement === "top" && "origin-bottom")}
            onMouseDown={(e) => e.preventDefault()}
          >
            {options.map((o, i) => {
              const isSelected = i === selectedIndex;
              return (
                <li
                  key={`${o.value}-${i}`}
                  id={`${listId}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={o.disabled || undefined}
                  onMouseMove={() => !o.disabled && active !== i && setActive(i)}
                  onClick={() => commit(i)}
                  className={cn(
                    "flex cursor-pointer select-none items-center gap-2 rounded-md py-1.5 pl-2 pr-3 text-text",
                    i === active && "bg-surface-2",
                    isSelected && "font-medium text-primary",
                    o.disabled && "cursor-not-allowed opacity-45",
                  )}
                >
                  <Check aria-hidden className={cn("h-4 w-4 shrink-0", isSelected ? "opacity-100" : "opacity-0")} />
                  <span className="truncate">{o.label}</span>
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
    </>
  );
});
