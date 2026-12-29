"use client";

import { useState } from "react";
import { UserCheck } from "lucide-react";
import { FilesDrop } from "@/components/client-bits";
import { ActionForm, SubmitButton } from "@/components/form";
import { Avatar, Card, Field, LinkButton, Select, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";

export function MinutesForm({
  action,
  agendas,
  invitees,
  status,
  discussionPoints,
  cancelHref,
}: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  agendas: { id: number; seq: number; title: string; resolution: string; visibility: string }[];
  invitees: { memberId: number; name: string; photo: string | null; designation: string | null; attended: boolean; response: string | null }[];
  status: string;
  discussionPoints: string;
  cancelHref: string;
}) {
  const [present, setPresent] = useState(() => new Set(invitees.filter((i) => i.attended).map((i) => i.memberId)));
  const toggle = (id: number) =>
    setPresent((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  return (
    <ActionForm action={action}>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card className="space-y-4 p-5">
            <h2 className="text-base font-bold">Agendas & Resolutions</h2>
            {agendas.map((a) => (
              <div key={a.id} className="rounded-xl border border-line p-4">
                <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                  <div className="font-semibold">
                    {a.seq}. {a.title}
                  </div>
                  <Select name={`visibility_${a.id}`} defaultValue={a.visibility} className="h-9 w-auto text-xs">
                    <option value="COMMITTEE">Visible to this committee</option>
                    <option value="ALL_COMMITTEES">Visible to all committee members</option>
                    <option value="ALL_MEMBERS">Visible to all members</option>
                  </Select>
                </div>
                <Textarea name={`resolution_${a.id}`} defaultValue={a.resolution} placeholder="Resolution / decision taken" />
              </div>
            ))}
          </Card>
          <Card className="space-y-4 p-5">
            <Field label="Discussion Points">
              <Textarea name="discussionPoints" defaultValue={discussionPoints} className="min-h-[140px]" placeholder="Key points discussed, action items, owners…" />
            </Field>
            <Field label="Add Attachments (minutes, photos)">
              <FilesDrop name="attachments" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp" hint="PDF, DOC, XLS, JPG, PNG · Max 10 MB each" optimize="meetings" />
            </Field>
          </Card>
        </div>
        <div className="space-y-4">
          <Card className="space-y-4 p-5">
            <Field label="Meeting Status" required>
              <Select name="status" defaultValue={status === "SCHEDULED" ? "COMPLETED" : status}>
                <option value="SCHEDULED">Scheduled</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </Select>
            </Field>
            <div className="flex justify-end gap-3">
              <LinkButton href={cancelHref} variant="outline">
                Cancel
              </LinkButton>
              <SubmitButton>Save Minutes</SubmitButton>
            </div>
          </Card>
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">Attendance</h2>
              <span className="text-xs font-semibold text-muted">
                {present.size} / {invitees.length} present
              </span>
            </div>
            <div className="mb-3 flex gap-3 text-xs font-semibold">
              <button type="button" className="text-brand-600 hover:underline" onClick={() => setPresent(new Set(invitees.map((i) => i.memberId)))}>
                Mark all
              </button>
              <button type="button" className="text-brand-600 hover:underline" onClick={() => setPresent(new Set(invitees.filter((i) => i.response === "ACCEPTED").map((i) => i.memberId)))}>
                Accepted only
              </button>
              <button type="button" className="text-muted hover:underline" onClick={() => setPresent(new Set())}>
                Clear
              </button>
            </div>
            <div className="thin-scroll max-h-[420px] space-y-1 overflow-y-auto">
              {invitees.map((i) => (
                <label key={i.memberId} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-50">
                  <input type="checkbox" name="attended" value={i.memberId} checked={present.has(i.memberId)} onChange={() => toggle(i.memberId)} className="h-4 w-4 accent-brand-600" />
                  <Avatar src={i.photo} name={i.name} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{i.name}</span>
                    {i.designation && <span className="text-xs text-muted">{i.designation}</span>}
                  </span>
                </label>
              ))}
            </div>
            {invitees.length > 0 && (
              // Same form as the minutes: saves everything on the page, then shows the attendance count.
              <div className="mt-4 flex justify-end border-t border-line pt-4">
                <SubmitButton name="saved" value="attendance" pendingText="Saving…">
                  <UserCheck className="h-4 w-4" /> Save Attendance
                </SubmitButton>
              </div>
            )}
            {invitees.length === 0 && <p className="text-sm text-muted">No members were invited to this meeting.</p>}
          </Card>
        </div>
      </div>
    </ActionForm>
  );
}
