"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorText } from "@/lib/api";

export type SaveStatus = "idle" | "pending" | "saving" | "saved" | "error";

const DELAY_MS = 1500;

/**
 * Debounced draft autosave. Saves are serialized through a promise chain so an older
 * request can never overwrite a newer one, and `flush()` lets submit wait for the last save.
 */
export function useAutosave(claimId: string) {
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [error, setError] = useState("");
  const pending = useRef<Record<string, unknown> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<boolean>>(Promise.resolve(true));

  const flush = useCallback((): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const data = pending.current;
    if (!data) return chain.current;
    pending.current = null;
    chain.current = chain.current.then(async () => {
      setStatus("saving");
      try {
        await api.patch(`/claims/${claimId}`, { data });
        if (!pending.current) setStatus("saved");
        setSavedAt(new Date());
        setError("");
        return true;
      } catch (err) {
        // Keep the newest unsaved data so a retry (or the next edit) sends it again.
        pending.current = pending.current ?? data;
        setStatus("error");
        setError(errorText(err));
        return false;
      }
    });
    return chain.current;
  }, [claimId]);

  const schedule = useCallback(
    (data: Record<string, unknown>) => {
      pending.current = data;
      setStatus("pending");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), DELAY_MS);
    },
    [flush],
  );

  // Best effort: save whatever is pending when the page unmounts.
  useEffect(() => () => void flush(), [flush]);

  return { status, savedAt, error, schedule, flush, hasPending: status === "pending" || status === "saving" || status === "error" };
}
