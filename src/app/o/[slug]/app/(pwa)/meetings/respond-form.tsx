"use client";

import { useState } from "react";
import { Check, CircleHelp, X } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/format";

export function RespondForm({ action, tentative, current, reason }: { action: (p: ActionResult, fd: FormData) => Promise<ActionResult>; tentative: boolean; current: string | null; reason: string | null }) {
  const [choice, setChoice] = useState(current ?? "");
  const opts = [
    { v: "ACCEPTED", l: "Accept", icon: Check, on: "bg-emerald-500 text-white ring-emerald-500" },
    ...(tentative ? [{ v: "TENTATIVE", l: "Tentative", icon: CircleHelp, on: "bg-amber-500 text-white ring-amber-500" }] : []),
    { v: "REJECTED", l: "Reject", icon: X, on: "bg-rose-500 text-white ring-rose-500" },
  ];
  return (
    <ActionForm action={action} className="space-y-3">
      {(s) => (
        <>
          <input type="hidden" name="response" value={choice} />
          <div className={cn("grid gap-2", tentative ? "grid-cols-3" : "grid-cols-2")}>
            {opts.map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() => setChoice(o.v)}
                className={cn("flex h-12 items-center justify-center gap-1.5 rounded-2xl text-sm font-bold ring-1 transition", choice === o.v ? o.on : "bg-white text-navy-900 ring-line")}
              >
                <o.icon className="h-4 w-4" /> {o.l}
              </button>
            ))}
          </div>
          {choice && choice !== "ACCEPTED" && (
            <Textarea name="reason" defaultValue={reason ?? ""} placeholder="Reason (required)" required aria-invalid={!!s?.fieldErrors?.reason} />
          )}
          {choice && (
            <SubmitButton className="h-11 w-full rounded-xl">{current ? "Update Response" : "Submit Response"}</SubmitButton>
          )}
        </>
      )}
    </ActionForm>
  );
}
