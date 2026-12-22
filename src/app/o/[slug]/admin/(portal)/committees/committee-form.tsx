"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { Card, Field, Input, LinkButton, Select, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { MemberPicker, QuickAddButton } from "@/components/master-data";

type Row = { key: number; memberId: string; designation: string };

export function CommitteeForm({
  action,
  values,
  members,
  designations: initialDesignations,
  slug,
  canAddDesignation,
  cancelHref,
}: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  values: { name?: string; description?: string; fromDate?: string; toDate?: string; isActive?: boolean; rows?: { memberId: number; designation: string }[] };
  members: { id: number; label: string }[];
  /** from Settings › Master Data › Committee Designations */
  designations: string[];
  slug: string;
  canAddDesignation: boolean;
  cancelHref: string;
}) {
  const [designations, setDesignations] = useState(initialDesignations);
  const fallback = designations.find((d) => /committee member/i.test(d)) ?? designations.at(-1) ?? "Member";
  const [rows, setRows] = useState<Row[]>(
    values.rows?.length ? values.rows.map((r, i) => ({ key: i, memberId: String(r.memberId), designation: r.designation })) : [{ key: 0, memberId: "", designation: designations[0] ?? fallback }],
  );
  const add = () => setRows((r) => [...r, { key: Math.max(0, ...r.map((x) => x.key)) + 1, memberId: "", designation: fallback }]);
  const update = (key: number, patch: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const chosen = new Set(rows.map((r) => r.memberId));

  return (
    <ActionForm action={action}>
      {(s) => {
        const fe = s?.fieldErrors ?? {};
        return (
          <Card className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                <div>
                  <h3 className="text-sm font-bold">Committee Members</h3>
                  <p className="text-xs text-muted">Search a member by name, then choose their designation.</p>
                </div>
                <button type="button" onClick={add} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
                  <Plus className="h-4 w-4" /> Add member
                </button>
              </div>
              <div className="space-y-2">
                {rows.map((r, i) => (
                  <div key={r.key} className="grid grid-cols-[1.5rem_1fr_2.5rem] items-center gap-2 sm:grid-cols-[2rem_1fr_280px_2.5rem] sm:gap-3">
                    <span className="text-sm font-semibold text-muted">{i + 1}.</span>
                    <MemberPicker name="memberId" members={members} value={r.memberId} onChange={(v) => update(r.key, { memberId: v })} taken={chosen} />
                    <div className="col-start-2 row-start-2 flex gap-2 sm:col-start-auto sm:row-start-auto">
                      <Select name="designation" value={r.designation} onChange={(e) => update(r.key, { designation: e.target.value })} aria-label="Designation" className="min-w-0 flex-1">
                        {!designations.includes(r.designation) && <option>{r.designation}</option>}
                        {designations.map((d) => (
                          <option key={d}>{d}</option>
                        ))}
                      </Select>
                      {canAddDesignation && (
                        <QuickAddButton
                          slug={slug}
                          kind="DESIGNATION"
                          title="Add Committee Designation"
                          label="Designation"
                          onAdded={(d) => {
                            setDesignations((x) => (x.includes(d.name) ? x : [...x, d.name]));
                            update(r.key, { designation: d.name });
                          }}
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setRows((x) => (x.length > 1 ? x.filter((y) => y.key !== r.key) : x))}
                      className="col-start-3 row-start-1 flex h-9 w-9 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 sm:col-start-auto sm:row-start-auto"
                      aria-label="Remove member"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-3 border-t border-line pt-4">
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
