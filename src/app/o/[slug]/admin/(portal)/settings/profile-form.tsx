"use client";

import { Save } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { ImageDrop } from "@/components/client-bits";
import { Field, Input, Select } from "@/components/ui";
import type { ActionResult } from "@/lib/action";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function ProfileForm({
  action,
  v,
  readOnly,
}: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  v: { name: string; regNo: string; tagline: string; upiId: string; upiPayeeName: string; fyStartMonth: number; ledgerVisibleToMembers: boolean; logo: string | null; banner: string | null };
  readOnly: boolean;
}) {
  return (
    <ActionForm action={action}>
      {(state) => {
        const fe = state?.fieldErrors ?? {};
        return (
          <fieldset disabled={readOnly} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-4">
              <Field label="Organization Name" required error={fe.name}>
                <Input name="name" defaultValue={v.name} required />
              </Field>
              <Field label="Registration No." error={fe.regNo}>
                <Input name="regNo" defaultValue={v.regNo} />
              </Field>
              <Field label="Dashboard Tagline" hint="Shown on the dashboard banner and member app">
                <Input name="tagline" defaultValue={v.tagline} placeholder="A vibrant community, a brighter future" />
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="UPI ID (GPay)" hint="Members pay event fees to this UPI ID">
                  <Input name="upiId" defaultValue={v.upiId} placeholder="club@okaxis" />
                </Field>
                <Field label="UPI Payee Name">
                  <Input name="upiPayeeName" defaultValue={v.upiPayeeName} />
                </Field>
              </div>
              <Field label="Financial Year Starts In">
                <Select name="fyStartMonth" defaultValue={String(v.fyStartMonth)}>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </Select>
              </Field>
              <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm">
                <input type="checkbox" name="ledgerVisibleToMembers" defaultChecked={v.ledgerVisibleToMembers} className="mt-0.5 h-4 w-4 accent-brand-600" />
                <span>
                  <b>Show financial ledger to members</b>
                  <span className="block text-xs text-muted">Members see the income/expense summary and ledger in the app.</span>
                </span>
              </label>
            </div>
            <div className="space-y-4">
              <Field label="Organization Logo">
                <ImageDrop name="logo" current={v.logo} />
              </Field>
              <Field label="Dashboard / App Banner Image" hint="Wide photo of your club house or ground">
                <ImageDrop name="banner" current={v.banner} label="Upload banner image" />
              </Field>
            </div>
            {!readOnly && (
              <div className="flex justify-end lg:col-span-2">
                <SubmitButton>
                  <Save className="h-4 w-4" /> Save Profile
                </SubmitButton>
              </div>
            )}
          </fieldset>
        );
      }}
    </ActionForm>
  );
}
