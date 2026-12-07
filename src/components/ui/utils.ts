export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

const CONTROL =
  "rounded-lg border border-border bg-surface text-text shadow-xs transition-[border-color,box-shadow] duration-150 placeholder:text-muted/70 hover:border-border-strong focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-[var(--ring)] disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-70";

/**
 * Shared look for inputs, selects, date fields and textareas.
 * Default width, height, padding and text size are left out when the caller sets its own,
 * so `className="w-auto h-7 text-xs"` wins without relying on CSS order.
 */
export function controlClasses(className: string | undefined, height = "h-9"): string {
  const c = ` ${className ?? ""}`;
  const has = (re: RegExp) => re.test(c);
  return cn(
    CONTROL,
    !has(/\s([\w-]+:)?w-/) && "w-full",
    height && !has(/\s([\w-]+:)?h-/) && height,
    !has(/\s([\w-]+:)?px-/) && "px-3",
    !has(/\s([\w-]+:)?py-/) && "py-2",
    !has(/\s([\w-]+:)?text-(xs|sm|base|lg|\[\d)/) && "text-sm",
  );
}

/** Builds the minimal change-event shape our callers read (`e.target.value`) for custom controls. */
export function syntheticChange<T extends Element>(value: string, name?: string): React.ChangeEvent<T> {
  const target = { value, name: name ?? "" };
  return { target, currentTarget: target } as unknown as React.ChangeEvent<T>;
}

/** Pass-through of aria-* and data-* attributes from a props bag. */
export function pickAria(props: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(props).filter(([k]) => k.startsWith("aria-") || k.startsWith("data-") || k === "title"));
}
