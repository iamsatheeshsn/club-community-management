"use client";

import { useState } from "react";
import { FilesDrop } from "@/components/client-bits";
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

export function ReferenceForm({ action, current, proofUrl }: { action: Act; current?: string | null; proofUrl?: string | null }) {
  // Controlled so the typed ID survives React's form reset when the server sends back an error.
  const [ref, setRef] = useState(current ?? "");
  return (
    <ActionForm action={action} className="space-y-3">
      {(s) => (
        <>
          <label className="block text-sm font-semibold text-navy-900">UPI Transaction ID / UTR</label>
          <Input name="reference" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. 412345678901" inputMode="text" autoComplete="off" required aria-invalid={!!s?.fieldErrors?.reference} />
          <p className="-mt-1 text-xs text-muted">The treasurer matches this with the club&apos;s bank statement before marking you as paid.</p>
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-navy-900">
              Payment Screenshot <span className="font-normal text-muted">(optional)</span>
            </label>
            <FilesDrop name="proof" accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf" hint={proofUrl ? "Choose a new one only to replace the screenshot already sent" : "Helps the treasurer verify faster · JPG, PNG or PDF · max 4 MB"} optimize="payment-proof" />
            {proofUrl && (
              <a href={proofUrl} target="_blank" rel="noopener" className="mt-1.5 inline-block text-xs font-semibold text-brand-700 underline">
                View screenshot already sent
              </a>
            )}
          </div>
          <SubmitButton className="h-11 w-full rounded-xl">Submit for Verification</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
