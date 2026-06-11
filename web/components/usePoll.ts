"use client";

import { useEffect, useState } from "react";

export function usePoll<T>(url: string, intervalMs: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let seq = 0;
    let inFlight = false;

    const tick = async () => {
      if (inFlight) return; // no overlapping requests
      inFlight = true;
      const my = ++seq;
      try {
        const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (alive && my === seq) {
          setData(json);
          setError(null);
        }
      } catch (e: any) {
        if (alive && my === seq) {
          setError(e?.name === "TimeoutError" ? "request timed out" : e?.message ?? "fetch failed");
        }
      } finally {
        inFlight = false;
      }
    };

    tick();
    const t = setInterval(tick, intervalMs);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [url, intervalMs]);

  return { data, error };
}

/** One shared ticking clock so N cards don't each spawn a timer. */
export function useNow(intervalMs = 15_000) {
  const [now, setNow] = useState<number | null>(null); // null on SSR/first render → hydration-safe
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
