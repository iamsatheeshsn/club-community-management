"use client";

import { useState } from "react";
import { SendHorizonal, Sparkles } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { PhotoPicker } from "@/components/photo-picker";
import { Field, Input, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/format";

const IDEAS = ["Weekend plans 🎉", "Photos from the event 📸", "Suggestion for the club 💡", "Help needed 🙋", "Congratulations 🎊"];

/** Start a discussion: title, message and up to four photos. */
export function ThreadForm({ action, app }: { action: (p: ActionResult, fd: FormData) => Promise<ActionResult>; app?: boolean }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  return (
    <ActionForm action={action} className="space-y-4">
      {(state) => {
        const fe = state?.fieldErrors ?? {};
        return (
          <>
            <Field label="Title" required error={fe.title}>
              <Input name="title" required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What would you like to talk about?" className="h-11 text-[15px] font-semibold" />
            </Field>
            {!title && (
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
              <Textarea name="body" required maxLength={5000} rows={app ? 6 : 8} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Share your thoughts, news or a question with members…" />
              <span className="block text-right text-[11px] text-muted">{body.length}/5000</span>
            </Field>
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-ink">Photos (Optional)</span>
              <PhotoPicker name="images" max={4} />
              {fe.images && <span className="field-error">{fe.images}</span>}
            </div>
            <div className={cn("flex gap-2 pt-1", app ? "" : "justify-end border-t border-line pt-4")}>
              <SubmitButton pendingText="Posting…" className={app ? "h-11 w-full rounded-2xl" : ""}>
                <SendHorizonal className="h-4 w-4" /> Post Discussion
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
