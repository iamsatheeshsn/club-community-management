"use client";

import { Paperclip } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { FilesDrop } from "@/components/client-bits";
import { Card, Field, Input, LinkButton, Select, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";

export type TxnValues = {
  refNo?: string;
  date?: string;
  categoryId?: string;
  party?: string;
  amount?: string;
  mode?: string;
  description?: string;
};

export function TxnForm({
  type,
  action,
  values,
  categories,
  attachmentUrl,
  cancelHref,
}: {
  type: "INCOME" | "EXPENSE";
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  values: TxnValues;
  categories: { id: number; name: string }[];
  attachmentUrl?: string | null;
  cancelHref: string;
}) {
  const inc = type === "INCOME";
  return (
    <ActionForm action={action}>
      {(state) => {
        const fe = state?.fieldErrors ?? {};
        return (
          <Card className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field label={inc ? "Receipt Number" : "Voucher Number"} required error={fe.refNo}>
                <Input name="refNo" required defaultValue={values.refNo} />
              </Field>
              <Field label="Date" required error={fe.date}>
                <Input name="date" type="date" required defaultValue={values.date} />
              </Field>
              <Field label={inc ? "Income Category" : "Expense Category"} required error={fe.categoryId}>
                <Select name="categoryId" required defaultValue={values.categoryId ?? ""}>
                  <option value="">Select category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={inc ? "Received From" : "Paid To"} required error={fe.party}>
                <Input name="party" required defaultValue={values.party} placeholder={inc ? "Member / sponsor name" : "Vendor / person name"} />
              </Field>
              <Field label="Amount (₹)" required error={fe.amount}>
                <Input name="amount" type="number" min="0.01" step="0.01" required defaultValue={values.amount} />
              </Field>
              <Field label="Payment Mode" required error={fe.mode} hint="Cash goes to Money in Hand; all others to Bank.">
                <Select name="mode" defaultValue={values.mode ?? (inc ? "UPI" : "BANK")}>
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="GPAY">GPay</option>
                  <option value="BANK">Bank Transfer</option>
                  <option value="CHEQUE">Cheque</option>
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Field label={inc ? "Description" : "Description / Purpose"} required={!inc} error={fe.description}>
                <Textarea name="description" defaultValue={values.description} placeholder="Enter details" />
              </Field>
              <Field label={inc ? "Attachment (Optional)" : "Bill / Invoice (Optional)"}>
                <FilesDrop name="attachment" accept=".pdf,.jpg,.jpeg,.png,.webp" hint="PDF, JPG, PNG · Max 5 MB" optimize="finance" />
                {attachmentUrl && (
                  <a href={attachmentUrl} target="_blank" className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline">
                    <Paperclip className="h-4 w-4" /> View current attachment
                  </a>
                )}
              </Field>
            </div>
            <div className="flex justify-end gap-3 border-t border-line pt-4">
              <LinkButton href={cancelHref} variant="outline">
                Cancel
              </LinkButton>
              <SubmitButton>{inc ? "Save Income" : "Save Expense"}</SubmitButton>
            </div>
          </Card>
        );
      }}
    </ActionForm>
  );
}
