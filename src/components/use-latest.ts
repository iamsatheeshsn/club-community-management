"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Keeps data that a layout rendered (`initial`) current while the app stays open, without a page refresh. It asks
 * `url` again on every page change, when the app comes back into view, when a push message arrives, and on a timer.
 * A new `initial` (after a save) replaces what was fetched. `onSignedOut` runs when the server no longer accepts
 * the session.
 */
export function useLatest<T>(url: string | undefined, initial: T, every: number, { onLatest, onSignedOut }: { onLatest?: (data: T) => void; onSignedOut?: () => void } = {}) {
  const path = usePathname();
  const [base, setBase] = useState(initial);
  const [latest, setLatest] = useState<T | null>(null);
  if (base !== initial) {
    setBase(initial);
    setLatest(null);
  }
  const turn = useRef(0); // only the newest answer counts
  const then = useRef({ onLatest, onSignedOut });
  useEffect(() => {
    then.current = { onLatest, onSignedOut };
  });
  useEffect(() => {
    turn.current++;
  }, [initial]);

  const ask = useCallback(
    async (init?: RequestInit): Promise<"shown" | "overtaken" | false> => {
      if (!url) return false;
      const mine = ++turn.current;
      try {
        const res = await fetch(url, { cache: "no-store", redirect: "manual", ...init });
        if (res.type === "opaqueredirect") then.current.onSignedOut?.();
        if (!res.ok) return false;
        const data: T = await res.json();
        if (mine !== turn.current) return "overtaken";
        setLatest(data);
        then.current.onLatest?.(data);
        return "shown";
      } catch {
        return false; // offline: keep what is shown
      }
    },
    [url],
  );

  useEffect(() => {
    const soon = setTimeout(ask, 0);
    return () => clearTimeout(soon);
  }, [ask, path]);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") void ask();
    };
    const onPush = (e: MessageEvent) => e.data?.type === "new-content" && check();
    const timer = setInterval(check, every);
    document.addEventListener("visibilitychange", check);
    navigator.serviceWorker?.addEventListener("message", onPush);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      navigator.serviceWorker?.removeEventListener("message", onPush);
    };
  }, [ask, every]);

  return [latest ?? initial, ask] as const;
}
