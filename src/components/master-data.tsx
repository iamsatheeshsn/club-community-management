"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Loader2, Plus, Search, X } from "lucide-react";
import { Avatar, buttonClass } from "./ui";
import { cn } from "@/lib/format";
import { quickAddMasterData } from "@/server/settings";

type Kind = "MEMBER" | "INCOME" | "EXPENSE" | "DESIGNATION";

/**
 * The "+" beside a Master Data dropdown: a small pop-up with a name field, Save and Cancel. Saves to Master Data
 * on the server and hands the new entry back, so the dropdown can show and select it without leaving the form.
 * The pop-up is portalled and holds no <form> of its own, so it never submits (or validates) the page's form.
 */
export function QuickAddButton({ slug, kind, title, label, onAdded }: { slug: string; kind: Kind; title: string; label: string; onAdded: (item: { id: number; name: string }) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  const close = () => {
    setOpen(false);
    setName("");
    setError("");
  };
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const save = async () => {
    const v = name.trim();
    if (!v) {
      setError(`${label} is required`);
      input.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await quickAddMasterData(slug, kind, v);
      if ("error" in r) setError(r.error);
      else {
        onAdded(r);
        close();
      }
    } catch {
      setError("Could not save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 transition hover:bg-brand-100" title={title} aria-label={title}>
        <Plus className="h-4 w-4" />
      </button>
      {open &&
        createPortal(
          <div className="animate-fade fixed inset-0 z-[60] flex items-start justify-center bg-slate-950/45 p-4 pt-[14vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && close()}>
            <div role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} className="animate-pop w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
              <div className="hero-band flex items-center justify-between px-4 py-3">
                <h3 id={`${id}-t`} className="relative text-sm font-bold">
                  {title}
                </h3>
                <button type="button" onClick={close} className="relative rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white" aria-label="Close">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-4 p-4">
                <label className={cn("block space-y-1", error && "has-error")}>
                  <span className="text-xs font-semibold text-ink">
                    {label}
                    <span className="ml-0.5 text-rose-500">*</span>
                  </span>
                  <input
                    ref={input}
                    value={name}
                    maxLength={kind === "DESIGNATION" ? 60 : 80}
                    onChange={(e) => {
                      setName(e.target.value);
                      setError("");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        save();
                      }
                    }}
                    className="h-10 w-full rounded-xl border border-line bg-white px-3 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
                  />
                  {error && (
                    <span className="field-error" role="alert">
                      {error}
                    </span>
                  )}
                </label>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={close} className={buttonClass("outline")}>
                    Cancel
                  </button>
                  <button type="button" onClick={save} disabled={busy} className={buttonClass("primary")}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * Searchable dropdown for members (type a name or member ID), or committees with another `label`. Posts its choice as a hidden input, so it drops into any
 * form in place of a <select>. Members chosen in other rows can be passed in `taken` and are shown disabled.
 */
export function MemberPicker({
  name,
  members,
  value,
  onChange,
  taken,
  placeholder = "Search member by name…",
  label = "Member",
  required,
  photos,
}: {
  name: string;
  /** `label` is what is shown and searched; `name` and `photo` are used with `photos`. */
  members: { id: number; label: string; name?: string; photo?: string | null }[];
  value: string;
  onChange: (v: string) => void;
  taken?: Set<string>;
  placeholder?: string;
  /** What messages call this field. */
  label?: string;
  /** The form cannot be saved without a choice. */
  required?: boolean;
  /** Shows a small profile photo (or initials) beside each member. */
  photos?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const selected = members.find((m) => String(m.id) === value);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return members.filter((m) => words.every((w) => m.label.toLowerCase().includes(w))).slice(0, 200);
  }, [q, members]);

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: "nearest" });
  }, [hi]);

  const pick = (m: { id: number }) => {
    if (taken?.has(String(m.id)) && String(m.id) !== value) return;
    onChange(String(m.id));
    field.current?.dispatchEvent(new Event("change")); // clears a "Member is required" message
    setOpen(false);
    setQ("");
  };

  return (
    <div ref={box} className="relative min-w-0">
      {required ? (
        // a real (invisible) field, so the form's own "required" check and messages work for it too
        <input ref={field} name={name} value={value} onChange={() => {}} onFocus={() => button.current?.focus()} required aria-label={label} tabIndex={-1} autoComplete="off" className="pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0" />
      ) : (
        <input type="hidden" name={name} value={value} />
      )}
      <button
        ref={button}
        type="button"
        aria-label={selected ? `${label}: ${selected.label}` : `Select ${label.toLowerCase()}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        onClick={() => {
          setOpen((o) => !o);
          setHi(0);
        }}
        className={cn("flex h-9 w-full items-center gap-2 rounded-xl border border-line bg-white px-3 text-left text-sm transition hover:border-slate-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15", !selected && "text-muted")}
      >
        {photos && selected && <Avatar src={selected.photo} name={selected.name ?? selected.label} size={22} />}
        <span className="min-w-0 flex-1 truncate">{selected?.label ?? `Select ${label.toLowerCase()}`}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
      </button>
      {open && (
        <div className="animate-pop absolute left-0 right-0 top-10 z-40 overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-black/10">
          <div className="flex items-center gap-2 border-b border-line px-3">
            <Search className="h-4 w-4 shrink-0 text-muted" />
            <input
              ref={search}
              value={q}
              placeholder={placeholder}
              role="combobox"
              aria-expanded
              aria-controls={`${id}-list`}
              onChange={(e) => {
                setQ(e.target.value);
                setHi(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setHi((h) => Math.min(shown.length - 1, h + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setHi((h) => Math.max(0, h - 1));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  if (shown[hi]) pick(shown[hi]);
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setOpen(false);
                }
              }}
              className="h-10 w-full bg-transparent text-sm outline-none"
            />
          </div>
          <ul ref={list} id={`${id}-list`} role="listbox" className="thin-scroll max-h-64 overflow-y-auto py-1">
            {shown.map((m, i) => {
              const isTaken = !!taken?.has(String(m.id)) && String(m.id) !== value;
              const isSel = String(m.id) === value;
              return (
                <li
                  key={m.id}
                  data-i={i}
                  role="option"
                  aria-selected={isSel}
                  aria-disabled={isTaken}
                  onMouseEnter={() => setHi(i)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(m);
                  }}
                  className={cn("flex cursor-pointer items-center gap-2 px-3 py-2 text-sm", i === hi && "bg-brand-50", isTaken && "cursor-not-allowed opacity-40", isSel && "font-semibold text-brand-700")}
                >
                  {photos && <Avatar src={m.photo} name={m.name ?? m.label} size={28} />}
                  <span className="min-w-0 flex-1 truncate">{m.label}</span>
                  {isTaken && <span className="text-[11px] text-muted">already added</span>}
                  {isSel && <Check className="h-4 w-4" />}
                </li>
              );
            })}
            {shown.length === 0 && <li className="px-3 py-4 text-center text-sm text-muted">No {label.toLowerCase()} matches “{q}”.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
