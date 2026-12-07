"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorText } from "@/lib/api";

/**
 * Loads data whenever `key` changes. Responses from superseded requests are ignored,
 * so quickly changing filters never shows stale results.
 * Keeps the previous data while refetching (`loading` flags the refresh).
 */
export function useFetch<T>(key: string, load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const loader = useRef(load);
  loader.current = load;

  const run = useCallback(() => {
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    loader
      .current()
      .then((result) => {
        if (id === seq.current) setData(result);
      })
      .catch((err: unknown) => {
        if (id === seq.current) setError(errorText(err));
      })
      .finally(() => {
        if (id === seq.current) setLoading(false);
      });
  }, []);

  useEffect(() => {
    run();
  }, [key, run]);

  return { data, error, loading, reload: run };
}
