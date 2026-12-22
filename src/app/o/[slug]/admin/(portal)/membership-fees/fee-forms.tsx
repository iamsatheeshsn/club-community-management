"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/form";
import { Field, Input, Select } from "@/components/ui";
import type { ActionResult } from "@/lib/action";

type Act = (p: ActionResult, fd: FormData) => Promise<ActionResult>;

const MODES = [
  ["CASH", "Cash"],
  ["UPI", "UPI"],
  ["GPAY", "GPay"],
  ["BANK", "Bank Transfer"],
  ["CHEQUE", "Cheque"],
];

function ModeSelect({ defaultValue = "UPI", withEmpty }: { defaultValue?: string; withEmpty?: boolean }) {
  return (
    <Select name="mode" defaultValue={defaultValue}>
      {withEmpty && <option value="">—</option>}
      {MODES.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </Select>
  );
}

export function PayForm({ action, today, amount }: { action: Act; today: string; amount: string }) {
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
              <ModeSelect />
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

export function PlanForm({ action, values }: { action: Act; values?: { name?: string; periodStart?: string; periodEnd?: string; amount?: string } }) {
  return (
    <ActionForm action={action} closeOnSuccess>
      {(s) => (
        <div className="space-y-4">
          <Field label="Plan Name" required error={s?.fieldErrors?.name}>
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
            <SubmitButton>Save Plan</SubmitButton>
          </div>
        </div>
      )}
    </ActionForm>
  );
}

export function ContributionForm({ action, members, today }: { action: Act; members: { id: number; label: string }[]; today: string }) {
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
                <ModeSelect />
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
