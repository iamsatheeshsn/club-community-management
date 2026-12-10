"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ModalCloseContext } from "./form";
import { FileText, ImagePlus, Paperclip, UploadCloud, X } from "lucide-react";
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
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 pt-[8vh]" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div className={cn("w-full rounded-2xl bg-white shadow-2xl", wide ? "max-w-2xl" : "max-w-md")}>
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="text-base font-bold text-ink">{title}</h3>
              <button type="button" onClick={close} className="rounded-lg p-1 text-muted hover:bg-slate-100" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5">
              <ModalCloseContext.Provider value={close}>{typeof children === "function" ? children(close) : children}</ModalCloseContext.Provider>
            </div>
          </div>
        </div>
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
