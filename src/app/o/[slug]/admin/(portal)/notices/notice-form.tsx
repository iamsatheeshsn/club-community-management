"use client";

import { Ban, FileText, Send } from "lucide-react";
import { ActionForm, SubmitButton, ConfirmForm } from "@/components/form";
import { FilesDrop } from "@/components/client-bits";
import { RichText } from "@/components/rich-text";
import { Card, Field, Input, LinkButton, Select } from "@/components/ui";
import type { ActionResult } from "@/lib/action";

export type NoticeValues = {
  title?: string;
  bodyHtml?: string;
  priority?: string;
  noticeDate?: string;
  publishDate?: string;
  validFrom?: string;
  validTo?: string;
  audience?: string;
};

export function NoticeForm({
  action,
  values,
  audiences,
  attachments,
  removeAttachment,
  cancelHref,
}: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  values: NoticeValues;
  audiences: { value: string; label: string }[];
  attachments?: { id: number; name: string; url: string }[];
  removeAttachment?: (fd: FormData) => Promise<void>;
  cancelHref: string;
}) {
  return (
    <>
      <ActionForm action={action}>
        {(state) => {
          const fe = state?.fieldErrors ?? {};
          return (
            <Card className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]">
                <Field label="Title" required error={fe.title}>
                  <Input name="title" required defaultValue={values.title} placeholder="Enter notice title" />
                </Field>
                <Field label="Priority" required>
                  <Select name="priority" defaultValue={values.priority ?? "MEDIUM"}>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </Select>
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Notice Date" required error={fe.noticeDate}>
                  <Input name="noticeDate" type="date" required defaultValue={values.noticeDate} />
                </Field>
                <Field label="Publish Date" required error={fe.publishDate} hint="Visible in the app from this date">
                  <Input name="publishDate" type="date" required defaultValue={values.publishDate} />
                </Field>
                <Field label="Valid From (Show in app)" required error={fe.validFrom}>
                  <Input name="validFrom" type="date" required defaultValue={values.validFrom} />
                </Field>
                <Field label="Valid To" required error={fe.validTo}>
                  <Input name="validTo" type="date" required defaultValue={values.validTo} />
                </Field>
              </div>
              <Field label="Notice Details" required error={fe.bodyHtml}>
                <RichText name="bodyHtml" defaultValue={values.bodyHtml} placeholder="Enter notice details…" />
              </Field>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]">
                <Field label="Attachments (Optional)">
                  <FilesDrop name="attachments" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp" hint="PDF, DOC, DOCX, XLS, XLSX, JPG, PNG · Max 10 MB per file" optimize="notices" />
                </Field>
                <Field label="Publish To" required error={fe.audience}>
                  <Select name="audience" defaultValue={values.audience ?? "ALL"}>
                    {audiences.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
                <LinkButton href={cancelHref} variant="outline">
                  Cancel
                </LinkButton>
                <SubmitButton variant="outline" name="intent" value="draft">
                  <FileText className="h-4 w-4" /> Save as Draft
                </SubmitButton>
                <SubmitButton name="intent" value="publish">
                  <Send className="h-4 w-4" /> Publish Notice
                </SubmitButton>
              </div>
            </Card>
          );
        }}
      </ActionForm>
      {attachments && attachments.length > 0 && (
        <Card className="mt-4 p-4">
          <p className="mb-3 text-sm font-bold">Current Attachments</p>
          <ul className="space-y-2">
            {attachments.map((a) => (
              <li key={a.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <a href={a.url} target="_blank" className="flex items-center gap-2 font-medium text-brand-700 hover:underline">
                  <FileText className="h-4 w-4" /> {a.name}
                </a>
                {removeAttachment && (
                  <ConfirmForm action={removeAttachment} message={`Deactivate the attachment “${a.name}”? Members will no longer see it. It is kept and you can reactivate it later.`}>
                    <input type="hidden" name="id" value={a.id} />
                    <button className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50" title="Deactivate">
                      <Ban className="h-4 w-4" />
                    </button>
                  </ConfirmForm>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
