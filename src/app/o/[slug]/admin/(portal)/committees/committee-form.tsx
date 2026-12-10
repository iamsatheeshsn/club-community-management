"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { Card, Field, Input, LinkButton, Select, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { DESIGNATIONS } from "@/lib/constants";

type Row = { key: number; memberId: string; designation: string };

export function CommitteeForm({
  action,
  values,
  members,
  cancelHref,
}: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  values: { name?: string; description?: string; fromDate?: string; toDate?: string; isActive?: boolean; rows?: { memberId: number; designation: string }[] };
  members: { id: number; label: string }[];
  cancelHref: string;
}) {
  const [rows, setRows] = useState<Row[]>(
    values.rows?.length ? values.rows.map((r, i) => ({ key: i, memberId: String(r.memberId), designation: r.designation })) : [{ key: 0, memberId: "", designation: "President" }],
  );
  const add = () => setRows((r) => [...r, { key: Math.max(0, ...r.map((x) => x.key)) + 1, memberId: "", designation: "Member" }]);
  const update = (key: number, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const chosen = new Set(rows.map((r) => r.memberId));

  return (
    <ActionForm action={action}>
      {(s) => {
        const fe = s?.fieldErrors ?? {};
        return (
          <Card className="max-w-4xl space-y-6 p-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Committee Name" required error={fe.name}>
                <Input name="name" defaultValue={values.name} placeholder="Executive Committee" required />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Tenure From" required error={fe.fromDate}>
                  <Input type="date" name="fromDate" defaultValue={values.fromDate} required />
                </Field>
                <Field label="Tenure To" required error={fe.toDate}>
                  <Input type="date" name="toDate" defaultValue={values.toDate} required />
                </Field>
              </div>
            </div>
            <Field label="Description" error={fe.description}>
              <Textarea name="description" defaultValue={values.description} placeholder="Purpose and responsibilities" />
            </Field>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" name="isActive" defaultChecked={values.isActive ?? true} className="h-4 w-4 accent-brand-600" /> Active committee
            </label>

            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold">Committee Members</h3>
                <button type="button" onClick={add} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
                  <Plus className="h-4 w-4" /> Add member
                </button>
              </div>
              <div className="space-y-2">
                {rows.map((r, i) => (
                  <div key={r.key} className="grid grid-cols-[2rem_1fr_220px_2.5rem] items-center gap-3">
                    <span className="text-sm font-semibold text-muted">{i + 1}.</span>
                    <Select name="memberId" value={r.memberId} onChange={(e) => update(r.key, { memberId: e.target.value })} required>
                      <option value="">Select member</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id} disabled={chosen.has(String(m.id)) && r.memberId !== String(m.id)}>
                          {m.label}
                        </option>
                      ))}
                    </Select>
                    <Select name="designation" value={r.designation} onChange={(e) => update(r.key, { designation: e.target.value })}>
                      {DESIGNATIONS.map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </Select>
                    <button
                      type="button"
                      onClick={() => setRows((x) => (x.length > 1 ? x.filter((y) => y.key !== r.key) : x))}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50"
                      aria-label="Remove member"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-3 border-t border-line pt-5">
              <LinkButton href={cancelHref} variant="outline">
                Cancel
              </LinkButton>
              <SubmitButton>Save Committee</SubmitButton>
            </div>
          </Card>
        );
      }}
    </ActionForm>
  );
}
