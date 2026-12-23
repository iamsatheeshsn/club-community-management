"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ModalCloseContext } from "./form";
import { Camera, Check, Copy, FileText, ImagePlus, Loader2, Paperclip, Sparkles, UploadCloud, X } from "lucide-react";
import { buttonClass, type BtnVariant } from "./ui";
import { cn } from "@/lib/format";
import { compressImage, formatBytes } from "@/lib/compress-image";
import { imageRule } from "@/lib/image-rules";

/** Button that opens a modal dialog. Children receive a close() function. */
export function Modal({
  trigger,
  title,
  children,
  variant = "primary",
  size = "md",
  triggerClass,
  triggerTitle,
  wide,
}: {
  trigger: ReactNode;
  title: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  variant?: BtnVariant;
  size?: "sm" | "md" | "lg";
  triggerClass?: string;
  /** Name of an icon-only trigger (tooltip and screen readers). */
  triggerTitle?: string;
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title={triggerTitle} aria-label={triggerTitle} className={triggerClass ?? buttonClass(variant, size)}>
        {trigger}
      </button>
      {/* Portalled to <body>: an animated (transformed) ancestor such as <main> would otherwise make
          "fixed" relative to itself, pushing the dialog off-screen when the page is scrolled. */}
      {open &&
        createPortal(
        <div className="animate-fade fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/45 p-4 pt-[8vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div role="dialog" aria-modal="true" className={cn("animate-pop w-full overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5", wide ? "max-w-2xl" : "max-w-md")}>
            <div className="hero-band flex items-center justify-between px-4 py-3">
              <h3 className="relative text-sm font-bold">{title}</h3>
              <button type="button" onClick={close} className="relative rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4">
              <ModalCloseContext.Provider value={close}>{typeof children === "function" ? children(close) : children}</ModalCloseContext.Provider>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </>
  );
}

type Picked = { name: string; size: number; from?: number };

/**
 * Compresses the images chosen in a file input (see compressImage) and puts the smaller files back into the
 * input, so the form uploads them instead. While that runs, submitting the form is held and resumed afterwards,
 * so a quick click on Save never sends the original. `rule` is an upload module from IMAGE_RULES.
 */
function useImageOptimizer(ref: RefObject<HTMLInputElement | null>, rule: string | undefined) {
  const [busy, setBusy] = useState(false);
  const pending = useRef<Promise<unknown> | null>(null);
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const hold = (e: SubmitEvent) => {
      const job = pending.current;
      if (!job) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const submitter = e.submitter as HTMLElement | null;
      void job.then(() => form.requestSubmit(submitter && form.contains(submitter) ? submitter : undefined));
    };
    form.addEventListener("submit", hold, true);
    return () => form.removeEventListener("submit", hold, true);
  }, [ref]);

  const optimize = async (files: File[]): Promise<Picked[]> => {
    const plain = files.map((f) => ({ name: f.name, size: f.size }));
    if (!files.some((f) => f.type.startsWith("image/"))) return plain;
    setBusy(true);
    const job = Promise.all(files.map((f) => compressImage(f, imageRule(rule))));
    pending.current = job;
    try {
      const out = await job;
      const input = ref.current;
      if (input && pending.current === job && out.some((f, k) => f !== files[k])) {
        const dt = new DataTransfer();
        out.forEach((f) => dt.items.add(f));
        input.files = dt.files;
      }
      return out.map((f, k) => ({ name: f.name, size: f.size, from: f !== files[k] ? files[k].size : undefined }));
    } catch {
      return plain;
    } finally {
      if (pending.current === job) {
        pending.current = null;
        setBusy(false);
      }
    }
  };
  return { busy, optimize };
}

function SavedNote({ busy, picked }: { busy: boolean; picked: Picked[] }) {
  if (busy)
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Optimizing image…
      </span>
    );
  const shrunk = picked.filter((p) => p.from);
  if (!shrunk.length) return null;
  const before = shrunk.reduce((n, p) => n + p.from!, 0);
  const after = shrunk.reduce((n, p) => n + p.size, 0);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
      <Sparkles className="h-3.5 w-3.5" /> Optimized {formatBytes(before)} → {formatBytes(after)}
    </span>
  );
}

/** Image picker with drag & drop and preview. Pictures are resized and converted to WebP before upload. */
export function ImageDrop({
  name,
  current,
  label = "Drag & drop image here or click to upload",
  hint = "JPG, PNG or WebP · optimized automatically",
  round,
  optimize: rule,
}: {
  name: string;
  current?: string | null;
  label?: string;
  hint?: string;
  round?: boolean;
  /** Upload module whose size rule applies (IMAGE_RULES); defaults from the field name. */
  optimize?: string;
}) {
  const [preview, setPreview] = useState<string | null>(current ?? null);
  const ref = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [picked, setPicked] = useState<Picked[]>([]);
  const { busy, optimize } = useImageOptimizer(ref, rule ?? (name === "logo" ? "logo" : name === "photo" ? "members" : "banner"));
  const pick = (f?: File) => {
    if (!f) return;
    setPreview(URL.createObjectURL(f));
    setPicked([]);
    void optimize([f]).then(setPicked);
  };
  return (
    <div
      onClick={() => ref.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const f = e.dataTransfer.files?.[0];
        if (f && ref.current) {
          const dt = new DataTransfer();
          dt.items.add(f);
          ref.current.files = dt.files;
          pick(f);
        }
      }}
      className={cn("flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-5 text-center transition", drag ? "border-brand-500 bg-brand-50" : "border-line bg-slate-50/60 hover:border-brand-200")}
    >
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className={cn("h-24 w-24 object-cover", round ? "rounded-full" : "rounded-xl")} />
      ) : (
        <ImagePlus className="h-9 w-9 text-slate-400" />
      )}
      <span className="text-sm text-ink">{preview ? "Click to change" : label}</span>
      {busy || picked.some((p) => p.from) ? <SavedNote busy={busy} picked={picked} /> : <span className="text-xs text-muted">{hint}</span>}
      <input ref={ref} type="file" name={name} accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}

/** Round profile photo with a camera button, for the member app. Same compression as ImageDrop. */
export function AvatarPicker({ name, current, initials }: { name: string; current?: string | null; initials: string }) {
  const [preview, setPreview] = useState<string | null>(current ?? null);
  const [picked, setPicked] = useState<Picked[]>([]);
  const ref = useRef<HTMLInputElement>(null);
  const { busy, optimize } = useImageOptimizer(ref, "members");
  const pick = (f?: File) => {
    if (!f) return;
    setPreview(URL.createObjectURL(f));
    setPicked([]);
    void optimize([f]).then(setPicked);
  };
  return (
    <div className="flex flex-col items-center gap-2">
      <button type="button" onClick={() => ref.current?.click()} className="relative rounded-full focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-200" aria-label={preview ? "Change profile photo" : "Add profile photo"}>
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="h-24 w-24 rounded-full object-cover shadow-lg ring-4 ring-white" />
        ) : (
          <span className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-500 text-2xl font-extrabold text-white shadow-lg ring-4 ring-white">{initials}</span>
        )}
        <span className="absolute -bottom-0.5 -right-0.5 flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-white shadow-md ring-2 ring-white">
          <Camera className="h-4 w-4" />
        </span>
      </button>
      {busy || picked.some((p) => p.from) ? <SavedNote busy={busy} picked={picked} /> : <span className="text-xs text-muted">{preview ? "Tap to change your photo" : "Tap to add your photo"}</span>}
      <input ref={ref} type="file" name={name} accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}

/** Multi/single file picker showing chosen file names. Images among them are compressed before upload. */
export function FilesDrop({ name, multiple, accept, hint, optimize: rule }: { name: string; multiple?: boolean; accept: string; hint: string; optimize?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<Picked[]>([]);
  const { busy, optimize } = useImageOptimizer(ref, rule);
  // A form reset (e.g. React resetting the form after a server action) empties the input; drop the stale names too.
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const clear = () => setFiles([]);
    form.addEventListener("reset", clear);
    return () => form.removeEventListener("reset", clear);
  }, []);
  const choose = (list: File[]) => {
    setFiles(list.map((f) => ({ name: f.name, size: f.size })));
    void optimize(list).then(setFiles);
  };
  return (
    <div>
      <div onClick={() => ref.current?.click()} className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-line bg-slate-50/60 px-4 py-4 hover:border-brand-200">
        <div className="flex items-center gap-3">
          {multiple ? <UploadCloud className="h-6 w-6 text-brand-600" /> : <Paperclip className="h-5 w-5 text-brand-600" />}
          <div>
            <p className="text-sm font-medium text-ink">{multiple ? "Drag & drop files here or click to upload" : "Choose a file"}</p>
            <p className="text-xs text-muted">{hint}</p>
          </div>
        </div>
        <span className={buttonClass("outline", "sm")}>Choose File</span>
      </div>
      <input ref={ref} type="file" name={name} multiple={multiple} accept={accept} className="hidden" onChange={(e) => choose(Array.from(e.target.files ?? []))} />
      {files.length > 0 && (
        <ul className="mt-2 space-y-1">
          {files.map((f, k) => (
            <li key={`${f.name}-${k}`} className="flex items-center gap-2 text-xs text-ink">
              <FileText className="h-3.5 w-3.5 text-muted" /> {f.name}
              <span className="text-muted">· {f.from ? `${formatBytes(f.from)} → ${formatBytes(f.size)}` : formatBytes(f.size)}</span>
            </li>
          ))}
        </ul>
      )}
      {busy && (
        <div className="mt-1.5">
          <SavedNote busy picked={[]} />
        </div>
      )}
    </div>
  );
}

export function PrintButton({ children }: { children: ReactNode }) {
  return (
    <button type="button" onClick={() => window.print()} className={buttonClass("outline")}>
      {children}
    </button>
  );
}

/** Auto-fills a slug input from a name input (create forms). */
export function SlugField({ defaultName, defaultSlug, locked }: { defaultName?: string; defaultSlug?: string; locked?: boolean }) {
  const [name, setName] = useState(defaultName ?? "");
  const [slug, setSlug] = useState(defaultSlug ?? "");
  const [touched, setTouched] = useState(!!defaultSlug);
  const auto = (v: string) =>
    v
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40);
  return (
    <div className="grid gap-4">
      <label className="block space-y-1.5">
        <span className="text-[13px] font-semibold text-ink">
          Organization Name<span className="ml-0.5 text-rose-500">*</span>
        </span>
        <input
          name="name"
          required
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!touched && !locked) setSlug(auto(e.target.value));
          }}
          placeholder="Enter organization name"
          className="h-10 w-full rounded-xl border border-line bg-white px-3.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-[13px] font-semibold text-ink">
          URL Slug<span className="ml-0.5 text-rose-500">*</span>
        </span>
        <div className="flex items-center rounded-xl border border-line bg-slate-50 text-sm focus-within:border-brand-500">
          <span className="pl-3.5 text-muted">/o/</span>
          <input
            name="slug"
            required
            readOnly={locked}
            value={slug}
            onChange={(e) => {
              setTouched(true);
              setSlug(auto(e.target.value));
            }}
            className="h-10 w-full rounded-r-xl bg-transparent px-1 focus:outline-none"
          />
        </div>
        <span className="block text-xs text-muted">{locked ? "The slug cannot be changed after creation." : "Used in the admin and member app addresses."}</span>
      </label>
    </div>
  );
}

/** Copies `text` to the clipboard and briefly shows "Copied". Falls back to execCommand on older browsers. */
export function CopyButton({ text, label = "Copy", className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const t = document.createElement("textarea");
      t.value = text;
      t.style.position = "fixed";
      t.style.opacity = "0";
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 1800);
  };
  return (
    <button type="button" onClick={copy} className={cn("inline-flex items-center justify-center gap-1.5 font-semibold transition active:scale-95", done ? "text-emerald-600" : "text-brand-700", className)}>
      {done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      {done ? "Copied" : label}
    </button>
  );
}
