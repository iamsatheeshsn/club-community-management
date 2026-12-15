"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ModalCloseContext } from "./form";
import { Check, Copy, FileText, ImagePlus, Paperclip, UploadCloud, X } from "lucide-react";
import { buttonClass, type BtnVariant } from "./ui";
import { cn } from "@/lib/format";

/** Button that opens a modal dialog. Children receive a close() function. */
export function Modal({
  trigger,
  title,
  children,
  variant = "primary",
  size = "md",
  triggerClass,
  wide,
}: {
  trigger: ReactNode;
  title: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  variant?: BtnVariant;
  size?: "sm" | "md" | "lg";
  triggerClass?: string;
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
      <button type="button" onClick={() => setOpen(true)} className={triggerClass ?? buttonClass(variant, size)}>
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

/** Image picker with drag & drop and preview. */
export function ImageDrop({ name, current, label = "Drag & drop image here or click to upload", hint = "JPG, PNG (Max 2 MB)", round }: { name: string; current?: string | null; label?: string; hint?: string; round?: boolean }) {
  const [preview, setPreview] = useState<string | null>(current ?? null);
  const ref = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const pick = (f?: File) => {
    if (!f) return;
    setPreview(URL.createObjectURL(f));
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
      <span className="text-xs text-muted">{hint}</span>
      <input ref={ref} type="file" name={name} accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}

/** Multi/single file picker showing chosen file names. */
export function FilesDrop({ name, multiple, accept, hint }: { name: string; multiple?: boolean; accept: string; hint: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<string[]>([]);
  // A form reset (e.g. React resetting the form after a server action) empties the input; drop the stale names too.
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const clear = () => setFiles([]);
    form.addEventListener("reset", clear);
    return () => form.removeEventListener("reset", clear);
  }, []);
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
      <input ref={ref} type="file" name={name} multiple={multiple} accept={accept} className="hidden" onChange={(e) => setFiles(Array.from(e.target.files ?? []).map((f) => f.name))} />
      {files.length > 0 && (
        <ul className="mt-2 space-y-1">
          {files.map((f) => (
            <li key={f} className="flex items-center gap-2 text-xs text-ink">
              <FileText className="h-3.5 w-3.5 text-muted" /> {f}
            </li>
          ))}
        </ul>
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
