"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { MemberLive } from "@/lib/notifications";
import type { NewModule } from "@/lib/new-content";
import { cn } from "@/lib/format";
import { CountBadge } from "./count-badge";
import { useLatest } from "./use-latest";

const EVERY = 15_000;
type Live = MemberLive & { markRead: (ids: string[]) => Promise<boolean> };
const LiveContext = createContext<Live | null>(null);

/**
 * Keeps the whole member app current while it stays open: the unread counts and the bell from each answer, and the
 * page itself (home screen cards, lists, an open poll) by refreshing it when `version` says something was published,
 * changed, closed or deactivated. Text typed into a form on the page stays.
 */
export function LiveContent({ url, initial, children }: { url: string; initial: MemberLive; children: ReactNode }) {
  const router = useRouter();
  const editing = usePathname().endsWith("/profile/edit"); // its save check compares with what was first shown
  const shown = useRef(initial.version);
  useEffect(() => {
    shown.current = initial.version;
  }, [initial]);

  const [live, ask] = useLatest(url, initial, EVERY, {
    onLatest: (data) => {
      if (data.version === shown.current || editing) return;
      shown.current = data.version;
      router.refresh();
    },
    onSignedOut: () => router.refresh(), // the server then sends them to the login page
  });

  // keepalive: the request survives the tap that also opens the item's page
  const markRead = useCallback(
    async (read: string[]) => {
      const done = await ask({ method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ read }) });
      if (done === "overtaken") await ask(); // the later answer may have been read before this was saved
      return !!done;
    },
    [ask],
  );
  const value = useMemo(() => ({ ...live, markRead }), [live, markRead]);
  return <LiveContext value={value}>{children}</LiveContext>;
}

export const useLive = () => useContext(LiveContext);

/** Unread count on a home screen icon (polls: waiting for the member's vote). */
export function ModuleCount({ module }: { module: string }) {
  const n = useLive()?.counts[module as NewModule] ?? 0;
  if (!n) return null;
  return (
    <>
      <CountBadge count={n} />
      <span className="sr-only">{module === "polls" ? `${n} waiting for your vote` : `${n} unread`}</span>
    </>
  );
}

/** Small red dot in front of the title of an item the member has not opened yet. */
export function NewDot({ show, className }: { show: boolean; className?: string }) {
  if (!show) return null;
  return (
    <span className={cn("mr-1.5 inline-block h-2 w-2 shrink-0 rounded-full bg-gradient-to-br from-rose-500 to-pink-500 align-middle", className)}>
      <span className="sr-only">New: </span>
    </span>
  );
}
