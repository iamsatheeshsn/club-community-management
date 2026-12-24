"use client";

import { useState } from "react";
import { SendHorizonal, Sparkles } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { MemberPicker } from "@/components/master-data";
import { PhotoPicker } from "@/components/photo-picker";
import { Field, Input, LinkButton, Select, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/format";

const IDEAS = ["Weekend plans 🎉", "Photos from the event 📸", "Suggestion for the club 💡", "Help needed 🙋", "Congratulations 🎊"];

type ThreadValues = { title: string; body: string; audience: string; committeeId: string };

/**
 * Start a discussion (who it is for, title, message and up to four photos), or edit one (`values`; photos stay as they are).
 * `audienceOnly`: a member wrote it, so only who can see it may be changed.
 */
export function ThreadForm({
  action,
  committees,
  values,
  audienceOnly,
  cancelHref,
}: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>;
  committees: { id: number; name: string; count: number }[];
  values?: ThreadValues;
  audienceOnly?: boolean;
  cancelHref: string;
}) {
  const [title, setTitle] = useState(values?.title ?? "");
  const [body, setBody] = useState(values?.body ?? "");
  const [audience, setAudience] = useState(values?.audience ?? "ALL");
  const [committeeId, setCommitteeId] = useState(values?.committeeId ?? "");
  const committee = committees.find((c) => String(c.id) === committeeId);
  return (
    <ActionForm action={action} className="space-y-4">
      {(state) => {
        const fe = state?.fieldErrors ?? {};
        return (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Audience" required error={fe.audience} hint={audience === "ALL" ? "Every member can see it and reply" : undefined}>
                <Select name="audience" value={audience} onChange={(e) => setAudience(e.target.value)}>
                  <option value="ALL">All Members</option>
                  <option value="COMMITTEE">Committee</option>
                </Select>
              </Field>
              {audience === "COMMITTEE" && (
                <div className={cn("space-y-1", fe.committeeId && "has-error")}>
                  <span className="block text-xs font-semibold text-ink">
                    Committee<span className="ml-0.5 text-rose-500">*</span>
                  </span>
                  <MemberPicker name="committeeId" label="Committee" required members={committees.map((c) => ({ id: c.id, label: c.name }))} value={committeeId} onChange={setCommitteeId} placeholder="Search committees…" />
                  {fe.committeeId ? (
                    <span className="field-error" role="alert">
                      {fe.committeeId}
                    </span>
                  ) : (
                    <span className="block text-xs text-muted">
                      {committees.length === 0 ? "There are no committees yet. Add one under Committees first." : committee ? `Only its ${committee.count} ${committee.count === 1 ? "member" : "members"} can see it and reply` : "Only members of this committee can see it and reply"}
                    </span>
                  )}
                </div>
              )}
            </div>
            {!audienceOnly && (
              <>
                <Field label="Title" required error={fe.title}>
                  <Input name="title" required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What would you like to talk about?" className="h-11 text-[15px] font-semibold" />
                </Field>
                {!title && !values && (
                  <div className="-mt-2 flex flex-wrap gap-1.5">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-muted">
                      <Sparkles className="h-3 w-3 text-amber-500" /> Ideas:
                    </span>
                    {IDEAS.map((i) => (
                      <button key={i} type="button" onClick={() => setTitle(i)} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-brand-50 hover:text-brand-700">
                        {i}
                      </button>
                    ))}
                  </div>
                )}
                <Field label="Message" required error={fe.body}>
                  <Textarea name="body" required maxLength={5000} rows={8} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Share your thoughts, news or a question with members…" />
                  <span className="block text-right text-[11px] text-muted">{body.length}/5000</span>
                </Field>
              </>
            )}
            {!values && (
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-ink">Photos (Optional)</span>
                <PhotoPicker name="images" max={4} />
                {fe.images && <span className="field-error">{fe.images}</span>}
              </div>
            )}
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <LinkButton href={cancelHref} variant="outline">
                Cancel
              </LinkButton>
              <SubmitButton pendingText={values ? "Saving…" : "Posting…"}>
                {values ? (
                  "Save Changes"
                ) : (
                  <>
                    <SendHorizonal className="h-4 w-4" /> Post Discussion
                  </>
                )}
              </SubmitButton>
            </div>
          </>
        );
      }}
    </ActionForm>
  );
}

/** Reply box with an optional photo. */
export function ReplyForm({ action, app, placeholder = "Write a reply…" }: { action: (p: ActionResult, fd: FormData) => Promise<ActionResult>; app?: boolean; placeholder?: string }) {
  return (
    <ActionForm action={action} resetOnSuccess className="space-y-2.5">
      <Textarea name="body" required maxLength={3000} rows={app ? 3 : 3} placeholder={placeholder} aria-label="Reply" className="bg-white" />
      <div className="flex flex-wrap items-end justify-between gap-2">
        <PhotoPicker name="image" max={1} compact label="Photo" />
        <SubmitButton pendingText="Sending…" size="sm" className={app ? "h-10 rounded-xl px-4" : ""}>
          <SendHorizonal className="h-4 w-4" /> Reply
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
