"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { ArrowRight, Building2, CircleAlert, Loader2, Smartphone } from "lucide-react";
import { cn } from "@/lib/format";
import { goToOrg, type GoToOrgState } from "@/server/landing";

function GoButton({ area, children, className }: { area: "admin" | "app"; children: React.ReactNode; className: string }) {
  const { pending, data } = useFormStatus();
  const busy = pending && data?.get("area") === area;
  return (
    <button name="area" value={area} disabled={pending} className={cn("flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white transition hover:-translate-y-px disabled:opacity-70", className)}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

/** Landing-page box that sends a user to their club's admin portal or member app by its short name. */
export function GoToOrgForm({ showDemo }: { showDemo: boolean }) {
  const [state, action] = useActionState<GoToOrgState, FormData>(goToOrg, undefined);
  const [clientError, setClientError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<GoToOrgState>(undefined);
  const error = clientError ?? (state && state !== dismissed ? state.error : undefined);

  return (
    <form
      action={action}
      noValidate
      onSubmit={(e) => {
        const v = String(new FormData(e.currentTarget).get("slug") ?? "").trim();
        if (!v) {
          e.preventDefault();
          setClientError("Enter your organization’s short name.");
          e.currentTarget.querySelector("input")?.focus();
        } else setClientError(null);
      }}
      className="relative animate-rise rounded-[28px] bg-white/95 p-7 text-ink shadow-2xl shadow-navy-950/40 ring-1 ring-white/60 backdrop-blur"
    >
      <span className="absolute inset-x-8 -top-px h-px bg-gradient-to-r from-transparent via-brand-400 to-transparent" />
      <p className="text-lg font-extrabold tracking-tight">Go to your organization</p>
      <p className="mb-5 mt-1 text-sm text-muted">Enter your organization&apos;s short name (URL slug).</p>
      <div
        className={cn(
          "flex items-center rounded-xl border bg-slate-50 text-sm shadow-inner transition focus-within:bg-white focus-within:ring-4",
          error ? "border-rose-400 focus-within:border-rose-500 focus-within:ring-rose-100" : "border-line focus-within:border-brand-500 focus-within:ring-brand-100",
        )}
      >
        <span className="pl-4 font-semibold text-muted">/o/</span>
        <input
          name="slug"
          defaultValue={state?.slug}
          key={state?.slug ?? ""}
          aria-label="Organization short name"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "go-to-org-error" : undefined}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={showDemo ? "demo" : "your-club"}
          onChange={() => {
            setClientError(null);
            setDismissed(state);
          }}
          className="h-12 w-full bg-transparent px-1 focus:outline-none"
        />
      </div>
      {error && (
        <p id="go-to-org-error" role="alert" className="animate-pop mt-2 flex items-start gap-1.5 text-[13px] font-medium text-rose-700">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <GoButton area="admin" className="bg-gradient-to-b from-navy-800 to-navy-950 shadow-lg shadow-navy-900/30">
          <Building2 className="h-4 w-4" /> Admin Portal
        </GoButton>
        <GoButton area="app" className="bg-gradient-to-b from-brand-500 to-brand-700 shadow-lg shadow-brand-600/30">
          <Smartphone className="h-4 w-4" /> Member App
        </GoButton>
      </div>
      {showDemo && (
        <p className="mt-5 flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-xs text-brand-800">
          Demo organization: <b>demo</b> <ArrowRight className="h-3 w-3" />
        </p>
      )}
    </form>
  );
}
