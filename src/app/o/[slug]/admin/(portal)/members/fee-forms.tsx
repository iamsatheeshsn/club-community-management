"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { Field, Input, Select } from "@/components/ui";
import { ModeSelect } from "@/components/mode-select";
import type { ActionResult } from "@/lib/action";
import type { PayModeOption } from "@/lib/constants";

type Act = (p: ActionResult, fd: FormData) => Promise<ActionResult>;

export function PayForm({ action, today, amount, modes }: { action: Act; today: string; amount: string; modes: PayModeOption[] }) {
  return (
    <ActionForm action={action} closeOnSuccess>
      {(s) => (
        <div className="space-y-4">
          <div className="rounded-xl bg-brand-50 px-4 py-3 text-sm">
            Amount: <b>{amount}</b> — an income entry will be added to the ledger automatically.
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Payment Date" required error={s?.fieldErrors?.paidOn}>
              <Input type="date" name="paidOn" defaultValue={today} required />
            </Field>
            <Field label="Mode" required error={s?.fieldErrors?.mode}>
              <ModeSelect modes={modes} preferred="UPI" />
            </Field>
          </div>
          <Field label="Reference / Transaction No." error={s?.fieldErrors?.reference}>
            <Input name="reference" placeholder="UPI ref, cheque no…" />
          </Field>
          <div className="flex justify-end">
            <SubmitButton>Mark as Paid</SubmitButton>
          </div>
        </div>
      )}
    </ActionForm>
  );
}

/** Settings › Membership Fee: this year's amount. Name and period go along unchanged. */
export function FeeAmountForm({ action, year, period, amount, canSave }: { action: Act; year: { name: string; periodStart: string; periodEnd: string }; period: string; amount: string; canSave: boolean }) {
  return (
    <ActionForm action={action} className="max-w-xl">
      {(s) => (
        <fieldset disabled={!canSave}>
          {Object.entries(year).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Amount per Member (₹)" required error={s?.fieldErrors?.amount} className="min-w-0 flex-1 basis-52">
              <Input type="number" name="amount" min="1" step="0.01" defaultValue={amount} placeholder="e.g. 600" required />
            </Field>
            {canSave && (
              <SubmitButton pendingText="Saving…">
                <Save className="h-4 w-4" /> Save
              </SubmitButton>
            )}
          </div>
          <p className="mt-2 text-xs text-muted">
            {year.name} · {period}
          </p>
        </fieldset>
      )}
    </ActionForm>
  );
}

export function PlanForm({ action, values }: { action: Act; values?: { name?: string; periodStart?: string; periodEnd?: string; amount?: string } }) {
  return (
    <ActionForm action={action} closeOnSuccess>
      {(s) => (
        <div className="space-y-4">
          <Field label="Name" required error={s?.fieldErrors?.name}>
            <Input name="name" defaultValue={values?.name} placeholder="Annual Membership 2026-27" required />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Period Start" required error={s?.fieldErrors?.periodStart}>
              <Input type="date" name="periodStart" defaultValue={values?.periodStart} required />
            </Field>
            <Field label="Period End" required error={s?.fieldErrors?.periodEnd}>
              <Input type="date" name="periodEnd" defaultValue={values?.periodEnd} required />
            </Field>
          </div>
          <Field label="Amount per Member (₹)" required error={s?.fieldErrors?.amount}>
            <Input type="number" name="amount" min="1" step="0.01" defaultValue={values?.amount} required />
          </Field>
          <div className="flex justify-end">
            <SubmitButton>Save</SubmitButton>
          </div>
        </div>
      )}
    </ActionForm>
  );
}

export function ContributionForm({ action, members, today, modes }: { action: Act; members: { id: number; label: string }[]; today: string; modes: PayModeOption[] }) {
  const [status, setStatus] = useState("PAID");
  return (
    <ActionForm action={action} closeOnSuccess>
      {(s) => (
        <div className="space-y-4">
          <Field label="Member" required error={s?.fieldErrors?.memberId}>
            <Select name="memberId" required defaultValue="">
              <option value="">Select member</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Title" required error={s?.fieldErrors?.title}>
              <Input name="title" placeholder="Onam Celebration" required />
            </Field>
            <Field label="Purpose" error={s?.fieldErrors?.purpose}>
              <Input name="purpose" placeholder="Optional" />
            </Field>
            <Field label="Amount (₹)" required error={s?.fieldErrors?.amount}>
              <Input type="number" name="amount" min="1" step="0.01" required />
            </Field>
            <Field label="Date" required error={s?.fieldErrors?.date}>
              <Input type="date" name="date" defaultValue={today} required />
            </Field>
            <Field label="Status" required>
              <Select name="status" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="PAID">Paid</option>
                <option value="UNPAID">Not Paid (pledged)</option>
              </Select>
            </Field>
            {status === "PAID" && (
              <Field label="Mode" required error={s?.fieldErrors?.mode}>
                <ModeSelect modes={modes} preferred="UPI" />
              </Field>
            )}
          </div>
          {status === "PAID" && (
            <Field label="Reference No.">
              <Input name="reference" />
            </Field>
          )}
          <div className="flex justify-end">
            <SubmitButton>Save Contribution</SubmitButton>
          </div>
        </div>
      )}
    </ActionForm>
  );
}
