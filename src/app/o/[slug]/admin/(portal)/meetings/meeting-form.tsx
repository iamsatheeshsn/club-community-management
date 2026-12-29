"use client";

import { useState } from "react";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import { FilesDrop } from "@/components/client-bits";
import { ActionForm, SubmitButton } from "@/components/form";
import { Card, Field, Input, LinkButton, Select, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/format";

export type MeetingValues = {
  committeeId?: string;
  title?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  venue?: string;
  description?: string;
  responseMode?: string;
  agendas?: string[];
};

const MODES = [
  { v: "ACCEPT_REJECT", l: "Accept / Reject", d: "Members confirm or decline." },
  { v: "ACCEPT_REJECT_TENTATIVE", l: "Accept / Reject / Tentative", d: "Adds a 'maybe' option." },
  { v: "NONE", l: "No response needed", d: "Information only." },
];

export function MeetingForm({
  action,
  values,
  committees,
  cancelHref,
}: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  values: MeetingValues;
  committees: { id: number; name: string; count: number }[];
  cancelHref: string;
}) {
  const [agendas, setAgendas] = useState(() => (values.agendas?.length ? values.agendas : [""]).map((t, i) => ({ key: i, t })));
  const [mode, setMode] = useState(values.responseMode ?? "ACCEPT_REJECT");
  const [committee, setCommittee] = useState(values.committeeId ?? "");
  const sel = committees.find((c) => String(c.id) === committee);

  return (
    <ActionForm action={action}>
      {(s) => {
        const fe = s?.fieldErrors ?? {};
        return (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
            <Card className="space-y-4 p-5">
              <h2 className="text-base font-bold">Meeting Details</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Committee" error={fe.committeeId} hint={sel ? `${sel.count} committee members will be invited` : "All active members will be invited"}>
                  <Select name="committeeId" value={committee} onChange={(e) => setCommittee(e.target.value)}>
                    <option value="">General Body (all members)</option>
                    {committees.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Meeting Title" required error={fe.title}>
                  <Input name="title" defaultValue={values.title} placeholder="Monthly Executive Meeting" required />
                </Field>
                <Field label="Date" required error={fe.date}>
                  <Input type="date" name="date" defaultValue={values.date} required />
                </Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Start Time" error={fe.startTime}>
                    <Input type="time" name="startTime" defaultValue={values.startTime} />
                  </Field>
                  <Field label="End Time" error={fe.endTime}>
                    <Input type="time" name="endTime" defaultValue={values.endTime} />
                  </Field>
                </div>
              </div>
              <Field label="Venue" required error={fe.venue}>
                <Input name="venue" defaultValue={values.venue} placeholder="Club House, Conference Hall" required />
              </Field>
              <Field label="Description" error={fe.description}>
                <Textarea name="description" defaultValue={values.description} placeholder="Purpose of the meeting" />
              </Field>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-semibold">
                    Agenda <span className="text-rose-500">*</span>
                  </span>
                  <button type="button" onClick={() => setAgendas((a) => [...a, { key: Math.max(...a.map((x) => x.key)) + 1, t: "" }])} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
                    <Plus className="h-4 w-4" /> Add agenda item
                  </button>
                </div>
                <div className="space-y-2">
                  {agendas.map((a, i) => (
                    <div key={a.key} className="flex items-center gap-2">
                      <GripVertical className="h-4 w-4 shrink-0 text-slate-300" />
                      <span className="w-6 text-sm font-semibold text-muted">{i + 1}.</span>
                      <Input name="agenda" value={a.t} onChange={(e) => setAgendas((x) => x.map((y) => (y.key === a.key ? { ...y, t: e.target.value } : y)))} placeholder="Agenda item" />
                      <button type="button" onClick={() => setAgendas((x) => (x.length > 1 ? x.filter((y) => y.key !== a.key) : x))} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50" aria-label="Remove agenda">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
            <div className="space-y-4">
              <Card className="space-y-3 p-5">
                <h2 className="text-base font-bold">Member Response</h2>
                {MODES.map((m) => (
                  <label key={m.v} className={cn("flex cursor-pointer gap-3 rounded-xl border p-3 transition", mode === m.v ? "border-brand-500 bg-brand-50/60" : "border-line hover:bg-slate-50")}>
                    <input type="radio" name="responseMode" value={m.v} checked={mode === m.v} onChange={() => setMode(m.v)} className="mt-1 accent-brand-600" />
                    <span>
                      <span className="block text-sm font-semibold">{m.l}</span>
                      <span className="text-xs text-muted">{m.d}</span>
                    </span>
                  </label>
                ))}
              </Card>
              <Card className="space-y-3 p-5">
                <h2 className="text-base font-bold">Attachments</h2>
                <FilesDrop name="attachments" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp" hint="PDF, DOC, XLS, JPG, PNG · Max 10 MB each" optimize="meetings" />
              </Card>
              <div className="flex justify-end gap-3">
                <LinkButton href={cancelHref} variant="outline">
                  Cancel
                </LinkButton>
                <SubmitButton>Save Meeting</SubmitButton>
              </div>
            </div>
          </div>
        );
      }}
    </ActionForm>
  );
}
