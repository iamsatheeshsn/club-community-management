"use client";

import { useOptimistic, useTransition } from "react";
import { Heart } from "lucide-react";
import { cn } from "@/lib/format";

/** Heart toggle that updates at once and saves in the background. */
export function LikeButton({ liked, count, action, size = "md" }: { liked: boolean; count: number; action: () => Promise<void>; size?: "sm" | "md" }) {
  const [state, setState] = useOptimistic({ liked, count });
  const [, start] = useTransition();
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        start(async () => {
          setState({ liked: !state.liked, count: state.count + (state.liked ? -1 : 1) });
          await action();
        });
      }}
      aria-pressed={state.liked}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-bold transition active:scale-90",
        size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm",
        state.liked ? "bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-200" : "bg-slate-100 text-slate-600",
      )}
    >
      <Heart className={cn(size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4", state.liked && "fill-rose-500 text-rose-500")} />
      {state.count > 0 ? state.count : "Like"}
    </button>
  );
}
