"use client";

import { useState } from "react";
import { Paperclip } from "lucide-react";
import { FilesDrop, ImageDrop } from "@/components/client-bits";
import { ActionForm, SubmitButton } from "@/components/form";
import { Card, Field, Input, LinkButton, Select, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";

type Act = (p: ActionResult, fd: FormData) => Promise<ActionResult>;

export type EventValues = {
  name?: string;
  code?: string;
  eventType?: string;
  venue?: string;
  fromDate?: string;
  toDate?: string;
  regStart?: string;
  regEnd?: string;
  amount?: string;
  regOpen?: boolean;
  description?: string;
};

const TYPES = ["Sports", "Cultural", "Social", "Meeting", "Workshop", "Fundraiser", "Trip", "Celebration", "Other"];

export function EventForm({ action, values, bannerUrl, attachmentUrl, cancelHref }: { action: Act; values: EventValues; bannerUrl?: string | null; attachmentUrl?: string | null; cancelHref: string }) {
  return (
    <ActionForm action={action}>
      {(s) => {
        const fe = s?.fieldErrors ?? {};
        return (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_380px]">
            <Card className="space-y-4 p-5">
              <h2 className="text-base font-bold">Event Details</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Event Name" required error={fe.name}>
                  <Input name="name" defaultValue={values.name} placeholder="Annual Sports Meet" required />
                </Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Event Code" error={fe.code}>
                    <Input name="code" defaultValue={values.code} placeholder="EVT-2026-01" />
                  </Field>
                  <Field label="Event Type" error={fe.eventType}>
                    <Select name="eventType" defaultValue={values.eventType ?? ""}>
                      <option value="">Select</option>
                      {TYPES.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <Field label="From Date" required error={fe.fromDate}>
                  <Input type="date" name="fromDate" defaultValue={values.fromDate} required />
                </Field>
                <Field label="To Date" required error={fe.toDate}>
                  <Input type="date" name="toDate" defaultValue={values.toDate} required />
                </Field>
                <Field label="Registration Start" error={fe.regStart}>
                  <Input type="date" name="regStart" defaultValue={values.regStart} />
                </Field>
                <Field label="Registration End" error={fe.regEnd}>
                  <Input type="date" name="regEnd" defaultValue={values.regEnd} />
                </Field>
                <Field label="Venue" error={fe.venue}>
                  <Input name="venue" defaultValue={values.venue} placeholder="Club Ground" />
                </Field>
                <Field label="Registration Amount (₹)" required error={fe.amount} hint="Use 0 for free events">
                  <Input type="number" name="amount" min="0" step="0.01" defaultValue={values.amount ?? "0"} required />
                </Field>
              </div>
              <Field label="Description" error={fe.description}>
                <Textarea name="description" defaultValue={values.description} className="min-h-[120px]" placeholder="What, who, schedule, rules…" />
              </Field>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="regOpen" defaultChecked={values.regOpen ?? true} className="h-4 w-4 accent-brand-600" /> Registration open
              </label>
            </Card>
            <div className="space-y-4">
              <Card className="space-y-3 p-5">
                <h2 className="text-base font-bold">Event Banner</h2>
                <ImageDrop name="banner" current={bannerUrl} optimize="events" />
              </Card>
              <Card className="space-y-3 p-5">
                <h2 className="text-base font-bold">Attachment</h2>
                <FilesDrop name="attachment" accept=".pdf,.jpg,.jpeg,.png,.webp" hint="Brochure / rules · PDF, JPG, PNG · Max 5 MB · images optimized automatically" optimize="events" />
                {attachmentUrl && (
                  <a href={attachmentUrl} target="_blank" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline">
                    <Paperclip className="h-4 w-4" /> Current attachment
                  </a>
                )}
              </Card>
              <div className="flex justify-end gap-3">
                <LinkButton href={cancelHref} variant="outline">
                  Cancel
                </LinkButton>
                <SubmitButton>Save Event</SubmitButton>
              </div>
            </div>
          </div>
        );
      }}
    </ActionForm>
  );
}

const MODES = [
  ["CASH", "Cash"],
  ["GPAY", "GPay"],
  ["UPI", "UPI"],
  ["BANK", "Bank Transfer"],
  ["CHEQUE", "Cheque"],
];

export function RegisterMemberForm({ action, members, free }: { action: Act; members: { id: number; label: string }[]; free: boolean }) {
  const [paid, setPaid] = useState(true);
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
          {!free && (
            <>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="paid" checked={paid} onChange={(e) => setPaid(e.target.checked)} className="h-4 w-4 accent-brand-600" /> Payment received now
              </label>
              {paid && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Mode" required error={s?.fieldErrors?.mode}>
                    <Select name="mode" defaultValue="CASH">
                      {MODES.map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Reference No.">
                    <Input name="reference" />
                  </Field>
                </div>
              )}
            </>
          )}
          <div className="flex justify-end">
            <SubmitButton>Register</SubmitButton>
          </div>
        </div>
      )}
    </ActionForm>
  );
}

export function EventPayForm({ action, amount, today }: { action: Act; amount: string; today: string }) {
  return (
    <ActionForm action={action} closeOnSuccess>
      {(s) => (
        <div className="space-y-4">
          <div className="rounded-xl bg-brand-50 px-4 py-3 text-sm">
            Amount: <b>{amount}</b> — posted to the ledger as Event Collection.
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Mode" required error={s?.fieldErrors?.mode}>
              <Select name="mode" defaultValue="CASH">
                {MODES.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Payment Date" required error={s?.fieldErrors?.paidOn}>
              <Input type="date" name="paidOn" defaultValue={today} required />
            </Field>
          </div>
          <Field label="Reference No.">
            <Input name="reference" />
          </Field>
          <div className="flex justify-end">
            <SubmitButton>Mark as Paid</SubmitButton>
          </div>
        </div>
      )}
    </ActionForm>
  );
}
