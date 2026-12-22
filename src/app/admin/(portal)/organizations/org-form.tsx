"use client";

import { useState } from "react";
import { Plus, Save } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { ImageDrop, SlugField } from "@/components/client-bits";
import { Card, Field, Input, LinkButton, SectionTitle, StatusPill } from "@/components/ui";
import type { ActionResult } from "@/lib/action";

type OrgValues = {
  name: string;
  slug: string;
  regNo: string;
  monthlyAmount: string;
  startDate: string;
  endDate: string;
  upiId: string;
  logo: string | null;
};

export function OrgForm({ action, values, isNew }: { action: (p: ActionResult, fd: FormData) => Promise<ActionResult>; values?: OrgValues; isNew: boolean }) {
  const [start, setStart] = useState(values?.startDate ?? "");
  const [end, setEnd] = useState(values?.endDate ?? "");
  const today = new Date().toISOString().slice(0, 10);
  const preview = !start || !end ? null : end < today ? "INACTIVE" : start > today ? "UPCOMING" : "ACTIVE";
  return (
    <ActionForm action={action}>
      {(state) => {
        const fe = state?.fieldErrors ?? {};
        return (
          <Card className="p-5">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <div>
                <SectionTitle>Organization Details</SectionTitle>
                <div className="space-y-4">
                  <SlugField defaultName={values?.name} defaultSlug={values?.slug} locked={!isNew} />
                  <Field label="Registration No." error={fe.regNo}>
                    <Input name="regNo" defaultValue={values?.regNo} placeholder="e.g. REG/12/2026" />
                  </Field>
                  <Field label="Organization Logo">
                    <ImageDrop name="logo" current={values?.logo} />
                  </Field>
                </div>
              </div>
              <div>
                <SectionTitle>Subscription Details</SectionTitle>
                <div className="space-y-4">
                  <Field label="Monthly Subscription Amount (₹)" required error={fe.monthlyAmount}>
                    <Input name="monthlyAmount" type="number" min="0" step="0.01" required defaultValue={values?.monthlyAmount} placeholder="Enter monthly amount" />
                  </Field>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Activation Start Date" required error={fe.startDate}>
                      <Input name="startDate" type="date" required value={start} onChange={(e) => setStart(e.target.value)} />
                    </Field>
                    <Field label="Activation End Date" required error={fe.endDate}>
                      <Input name="endDate" type="date" required value={end} onChange={(e) => setEnd(e.target.value)} />
                    </Field>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 text-sm">
                    <p className="mb-1 font-semibold">Subscription Status</p>
                    {preview ? (
                      <span className="flex items-center gap-2">
                        <StatusPill status={preview} />
                        <span className="text-xs text-muted">based on the selected period</span>
                      </span>
                    ) : (
                      <span className="text-xs text-muted">Select the activation period</span>
                    )}
                  </div>
                  <Field label="UPI ID (for member GPay payments)" error={fe.upiId}>
                    <Input name="upiId" defaultValue={values?.upiId} placeholder="e.g. myclub@okaxis" />
                  </Field>
                  {isNew && (
                    <>
                      <SectionTitle>First Organization Admin</SectionTitle>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field label="Admin Name">
                          <Input name="adminName" placeholder="Full name" />
                        </Field>
                        <Field label="Username" required error={fe.adminUsername}>
                          <Input name="adminUsername" required defaultValue="admin" />
                        </Field>
                        <Field label="Temporary Password" required error={fe.adminPassword} hint="Min 8 characters. Ask the admin to change it after first login." className="sm:col-span-2">
                          <Input name="adminPassword" type="text" required minLength={8} />
                        </Field>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="mt-8 flex justify-end gap-3 border-t border-line pt-4">
              <LinkButton href="/admin/organizations" variant="outline">
                Cancel
              </LinkButton>
              <SubmitButton pendingText="Saving…">
                {isNew ? <Plus className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                {isNew ? "Create Organization" : "Save Changes"}
              </SubmitButton>
            </div>
          </Card>
        );
      }}
    </ActionForm>
  );
}
