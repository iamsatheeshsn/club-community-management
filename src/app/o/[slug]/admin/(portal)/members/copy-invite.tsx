"use client";

import { useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, KeyRound, Loader2, MessageCircle, X } from "lucide-react";
import { ConfirmDialog } from "@/components/form";
import { toast } from "@/components/toaster";
import { createMemberInvite, type InviteResult } from "@/server/members";

type Ok = Extract<InviteResult, { ok: true }>;

/** Clipboard copy that still works when the text only arrives after a server round trip (Safari needs the
 *  ClipboardItem-with-promise form to keep the click's permission). Returns false if every route failed. */
async function copyLater(text: Promise<string>): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })) })]);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    await navigator.clipboard.writeText(await text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Members list › copy invite: creates a new temporary password for the member and copies a WhatsApp-ready message
 * (app link + mobile + password). Warns first when the member already set their own password, since it will be replaced.
 */
export function CopyInviteButton({ slug, memberId, name, hasOwnPin }: { slug: string; memberId: number; name: string; hasOwnPin: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ invite: Ok; copied: boolean } | null>(null);

  const run = () =>
    start(async () => {
      const req = createMemberInvite(slug, memberId);
      const text = req.then((r) => {
        if (!r.ok) throw new Error(r.error);
        return r.text;
      });
      const copied = await copyLater(text);
      const r = await req.catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : "Could not create the invite." }));
      if (!r.ok) {
        toast(r.error, "error");
        return;
      }
      setResult({ invite: r, copied });
      if (copied) toast(`Invite for ${r.name} copied. Paste it in WhatsApp.`);
    });

  return (
    <>
      <button
        type="button"
        onClick={() => (hasOwnPin ? setConfirm(true) : run())}
        disabled={pending}
        className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50 disabled:opacity-50"
        title="Copy app invite (link, mobile and a new temporary password)">
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}
      </button>
      <ConfirmDialog
        open={confirm}
        title="Replace this member's password?"
        message={`${name} has already set their own password. Copying an invite creates a new temporary password, and the password they use now will stop working.`}
        confirmLabel="Create new password & copy"
        tone="primary"
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          run();
        }}
      />
      {result && <InviteDialog invite={result.invite} copied={result.copied} onClose={() => setResult(null)} />}
    </>
  );
}

function InviteDialog({ invite, copied: initiallyCopied, onClose }: { invite: Ok; copied: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState(initiallyCopied);
  const box = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invite.text);
      setCopied(true);
      return;
    } catch {
      /* clipboard permission denied: fall back to selecting the text and the legacy copy command */
    }
    box.current?.focus();
    box.current?.select();
    if (document.execCommand("copy")) setCopied(true);
    else toast("Couldn't copy automatically. The text is selected: press Ctrl+C.", "error");
  };
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/45 p-4 pt-[8vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className="animate-pop w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
        <div className="hero-band flex items-center justify-between px-4 py-3">
          <h3 className="relative text-sm font-bold">App invite · {invite.name}</h3>
          <button type="button" onClick={onClose} className="relative rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="relative space-y-3 p-4">
          <p className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-semibold ${copied ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied. Paste it in WhatsApp to send." : "Not copied automatically. Use Copy below."}
          </p>
          {/* preview as the member will see it in WhatsApp */}
          <div className="max-h-[46vh] overflow-y-auto rounded-xl bg-[#efe7dd] p-3 ring-1 ring-inset ring-black/5">
            <div className="relative ml-auto w-[92%] rounded-xl rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-[13px] leading-[1.45] text-[#111b21] shadow-sm">
              <WhatsAppText text={invite.text} />
              <div className="mt-1 text-right text-[10px] text-[#667781]">now ✓✓</div>
            </div>
          </div>
          {/* exact text for the copy fallback (selectable, visually hidden) */}
          <textarea ref={box} readOnly value={invite.text} aria-hidden tabIndex={-1} className="pointer-events-none absolute h-px w-px opacity-0" />
          <p className="flex items-start gap-2 text-[11.5px] text-muted">
            <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            The temporary password is shown only now and is saved scrambled. Copy the invite again later to create a new one.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={copy} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink hover:bg-slate-50">
              <Copy className="h-4 w-4" /> {copied ? "Copy again" : "Copy"}
            </button>
            <a
              href={`https://wa.me/${invite.whatsapp}?text=${encodeURIComponent(invite.text)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700">
              <MessageCircle className="h-4 w-4" /> Open WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Renders WhatsApp markup (*bold*, _italic_, links) so the preview looks like the delivered message. */
function WhatsAppText({ text }: { text: string }) {
  const inline = (line: string, key: number) =>
    line.split(/(\*[^*\n]+\*|_[^_\n]+_|https?:\/\/\S+)/g).map((part, i) => {
      if (/^\*[^*]+\*$/.test(part)) return <b key={`${key}-${i}`}>{part.slice(1, -1)}</b>;
      if (/^_[^_]+_$/.test(part)) return <i key={`${key}-${i}`}>{part.slice(1, -1)}</i>;
      if (/^https?:\/\//.test(part)) return <span key={`${key}-${i}`} className="break-all text-[#027eb5] underline">{part}</span>;
      return part;
    });
  return (
    <div>
      {text.split("\n").map((line, i) => (line ? <div key={i}>{inline(line, i)}</div> : <div key={i} className="h-2.5" />))}
    </div>
  );
}
