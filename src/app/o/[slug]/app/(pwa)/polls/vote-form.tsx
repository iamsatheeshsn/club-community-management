"use client";

import { useState } from "react";
import { Check, Vote } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/format";
import { OPTION_TONES } from "@/lib/polls";

const LETTERS = "ABCDEFGHIJ";

/** Big tappable option cards: one choice (radio) or several (checkbox, up to `max`). */
export function VoteForm({ action, options, multiple, max, mine }: { action: (p: ActionResult, fd: FormData) => Promise<ActionResult>; options: { id: number; text: string }[]; multiple: boolean; max: number | null; mine: number[] }) {
  const [picked, setPicked] = useState<number[]>(mine);
  const limit = multiple ? (max ?? options.length) : 1;
  const toggle = (id: number) =>
    setPicked((p) => (multiple ? (p.includes(id) ? p.filter((x) => x !== id) : p.length >= limit ? p : [...p, id]) : [id]));
  const changed = picked.length !== mine.length || picked.some((p) => !mine.includes(p));
  return (
    <ActionForm action={action} className="space-y-3">
      <p className="text-[11px] font-semibold text-muted">
        {multiple ? `Choose ${max ? `up to ${max}` : "one or more"} · ${picked.length} selected` : "Choose one option"}
      </p>
      <div className="space-y-2">
        {options.map((o, i) => {
          const on = picked.includes(o.id);
          const full = multiple && !on && picked.length >= limit;
          return (
            <label
              key={o.id}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-2xl border-2 bg-white p-3 transition active:scale-[0.98]",
                on ? "border-brand-500 shadow-md shadow-brand-500/15" : "border-transparent shadow-card ring-1 ring-line/60",
                full && "opacity-50",
              )}
            >
              <input type={multiple ? "checkbox" : "radio"} name="option" value={o.id} checked={on} disabled={full} onChange={() => toggle(o.id)} className="sr-only" />
              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-sm font-extrabold text-white shadow-sm", OPTION_TONES[i % OPTION_TONES.length])}>{LETTERS[i]}</span>
              <span className="min-w-0 flex-1 text-sm font-semibold leading-snug text-navy-900 [overflow-wrap:anywhere]">{o.text}</span>
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center border-2 transition", multiple ? "rounded-lg" : "rounded-full", on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300")}>
                {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
              </span>
            </label>
          );
        })}
      </div>
      <SubmitButton pendingText="Saving…" className={cn("h-12 w-full rounded-2xl text-base", !picked.length || (mine.length > 0 && !changed) ? "pointer-events-none opacity-50" : "")}>
        <Vote className="h-5 w-5" /> {mine.length ? "Update my vote" : "Submit vote"}
      </SubmitButton>
    </ActionForm>
  );
}
