"use client";

import { ActionForm, SubmitButton } from "@/components/form";
import { Input } from "@/components/ui";
import type { ActionResult } from "@/lib/action";

type Act = (p: ActionResult, fd: FormData) => Promise<ActionResult>;

export function RegisterButton({ action, label }: { action: Act; label: string }) {
  return (
    <ActionForm action={action}>
      <SubmitButton variant="success" size="lg" className="h-12 w-full rounded-2xl text-base">
        {label}
      </SubmitButton>
    </ActionForm>
  );
}

export function ReferenceForm({ action, current }: { action: Act; current?: string | null }) {
  return (
    <ActionForm action={action} className="space-y-3">
      {(s) => (
        <>
          <label className="block text-sm font-semibold text-navy-900">UPI Transaction ID / UTR</label>
          <Input name="reference" defaultValue={current ?? ""} placeholder="e.g. 412345678901" inputMode="text" autoComplete="off" required aria-invalid={!!s?.fieldErrors?.reference} />
          <p className="-mt-1 text-xs text-muted">The treasurer matches this with the club&apos;s bank statement before marking you as paid.</p>
          <SubmitButton className="h-11 w-full rounded-xl">Submit for Verification</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
