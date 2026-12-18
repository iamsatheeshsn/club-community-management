"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, Sparkles, X } from "lucide-react";
import { compressImage, formatBytes } from "@/lib/compress-image";
import { cn } from "@/lib/format";
import { imageRule } from "@/lib/image-rules";

type Item = { file: File; url: string; from?: number };

/**
 * Picks up to `max` photos with thumbnails, one-tap remove and "add more". Each photo is resized and converted to
 * WebP in the browser before upload; submitting while that runs waits for it. The chosen files are kept in a hidden
 * file input named `name`, so the surrounding form sends them like any upload.
 */
export function PhotoPicker({ name, max = 4, module = "forums", compact, label = "Add photos" }: { name: string; max?: number; module?: string; compact?: boolean; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const pending = useRef<Promise<unknown> | null>(null);

  const current = useRef<Item[]>([]);
  // the real input always holds exactly the listed files (set right away, so a submit never sees a stale list)
  const commit = (next: Item[]) => {
    current.current = next;
    if (input.current) {
      const dt = new DataTransfer();
      next.forEach((i) => dt.items.add(i.file));
      input.current.files = dt.files;
    }
    setItems(next);
  };

  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const hold = (e: SubmitEvent) => {
      const job = pending.current;
      if (!job) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const submitter = e.submitter as HTMLElement | null;
      void job.then(() => setTimeout(() => form.requestSubmit(submitter && form.contains(submitter) ? submitter : undefined), 50));
    };
    const reset = () => {
      current.current.forEach((i) => URL.revokeObjectURL(i.url));
      current.current = [];
      setItems([]);
    };
    form.addEventListener("submit", hold, true);
    form.addEventListener("reset", reset);
    return () => {
      form.removeEventListener("submit", hold, true);
      form.removeEventListener("reset", reset);
    };
  }, []);

  const add = async (files: File[]) => {
    const room = max - current.current.length;
    const chosen = files.filter((f) => f.type.startsWith("image/")).slice(0, Math.max(0, room));
    if (!chosen.length) return;
    setBusy(true);
    const job = Promise.all(chosen.map((f) => compressImage(f, imageRule(module))));
    pending.current = job;
    try {
      const out = await job;
      commit([...current.current, ...out.map((f, k) => ({ file: f, url: URL.createObjectURL(f), from: f !== chosen[k] ? chosen[k].size : undefined }))].slice(0, max));
    } finally {
      if (pending.current === job) pending.current = null;
      setBusy(false);
    }
  };
  const remove = (k: number) => {
    URL.revokeObjectURL(current.current[k].url);
    commit(current.current.filter((_, i) => i !== k));
  };
  const saved = items.reduce((n, i) => n + (i.from ? i.from - i.file.size : 0), 0);
  const size = compact ? "h-16 w-16" : "h-24 w-24";

  return (
    <div>
      <input ref={input} type="file" name={name} multiple className="hidden" tabIndex={-1} aria-hidden />
      <input
        ref={chooser}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={max > 1}
        className="hidden"
        onChange={(e) => {
          void add(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        {items.map((i, k) => (
          <div key={i.url} className={cn("group relative overflow-hidden rounded-2xl shadow-sm ring-1 ring-line", size)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={i.url} alt="" className="h-full w-full object-cover" />
            <button type="button" onClick={() => remove(k)} className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition hover:bg-rose-600" aria-label="Remove photo">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {busy && (
          <div className={cn("flex items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100", size)}>
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
        {items.length < max && !busy && (
          <button
            type="button"
            onClick={() => chooser.current?.click()}
            className={cn(
              "flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-brand-200 bg-gradient-to-br from-brand-50/80 to-violet-50/80 text-brand-700 transition hover:border-brand-400 active:scale-95",
              items.length ? size : compact ? "h-16 px-4" : "h-24 px-6",
            )}
          >
            {items.length ? <ImagePlus className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
            <span className="text-[11px] font-bold">{items.length ? "Add more" : label}</span>
          </button>
        )}
      </div>
      <p className="mt-1.5 flex items-center gap-1 text-[11px] text-muted">
        {saved > 0 ? (
          <>
            <Sparkles className="h-3 w-3 text-emerald-500" /> <span className="font-semibold text-emerald-600">Optimized, saved {formatBytes(saved)}</span> · {items.length}/{max} photos
          </>
        ) : (
          <>
            {items.length}/{max} photos · JPG, PNG or WebP · resized automatically
          </>
        )}
      </p>
    </div>
  );
}
