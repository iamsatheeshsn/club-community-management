"use client";

import { createContext, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, useFormStatus } from "react-dom";
import { AlertTriangle, CheckCircle2, CircleAlert, HelpCircle, Loader2, X } from "lucide-react";
import { buttonClass, type BtnVariant } from "./ui";
import { cn } from "@/lib/format";
import { toast } from "./toaster";
import type { ActionResult } from "@/lib/action";

/** Provided by <Modal>; lets forms inside close it after a successful submit. */
export const ModalCloseContext = createContext<(() => void) | null>(null);

export function SubmitButton({
  children,
  variant = "primary",
  className,
  name,
  value,
  pendingText,
  size = "md",
}: {
  children: ReactNode;
  variant?: BtnVariant;
  className?: string;
  name?: string;
  value?: string;
  pendingText?: string;
  size?: "sm" | "md" | "lg";
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} className={buttonClass(variant, size, className)}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

/* ───────── validation (client + server field errors, rendered inline) ───────── */
type Ctl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function labelOf(el: Ctl): string {
  const lab = el.closest("label");
  const txt = lab?.querySelector("span")?.textContent ?? (el.id ? document.querySelector(`label[for="${el.id}"]`)?.textContent : null);
  const raw = (txt || el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.name || "This field").replace(/\*/g, "").trim();
  return raw.replace(/\s*\(.*?\)\s*$/, "") || "This field";
}

function messageFor(el: Ctl): string {
  const v = el.validity;
  const name = labelOf(el);
  if (v.valueMissing) return el.type === "file" ? `Please choose a file for ${name.toLowerCase()}` : el.type === "checkbox" ? `Please tick ${name.toLowerCase()}` : `${name} is required`;
  if (v.typeMismatch) return el.type === "email" ? "Enter a valid email address" : el.type === "url" ? "Enter a valid web address" : `${name} is not valid`;
  if (v.patternMismatch) return el.getAttribute("title") || `${name} is not in the expected format`;
  if (v.tooShort) return `${name} must be at least ${(el as HTMLInputElement).minLength} characters`;
  if (v.tooLong) return `${name} must be at most ${(el as HTMLInputElement).maxLength} characters`;
  if (el.type === "date" && (v.rangeUnderflow || v.rangeOverflow)) {
    const limit = v.rangeOverflow ? (el as HTMLInputElement).max : (el as HTMLInputElement).min;
    return `${name} cannot be ${v.rangeOverflow ? "after" : "before"} ${limit.split("-").reverse().join("-")}`;
  }
  if (v.rangeUnderflow) return `${name} must be ${(el as HTMLInputElement).min} or more`;
  if (v.rangeOverflow) return `${name} must be ${(el as HTMLInputElement).max} or less`;
  if (v.stepMismatch) return `${name} has too many decimal places`;
  if (v.badInput) return `${name} is not a valid value`;
  return el.validationMessage || `${name} is not valid`;
}

function errorHost(el: Ctl): { node: Element; inside: boolean } {
  const lab = el.closest("label");
  if (lab) return { node: lab, inside: true };
  const wrap = el.parentElement?.classList.contains("relative") ? el.parentElement : el;
  return { node: wrap, inside: false };
}

function clearAutoErrors(form: HTMLFormElement) {
  form.querySelectorAll("[data-auto-error]").forEach((n) => n.remove());
  form.querySelectorAll("[aria-invalid='true']").forEach((n) => n.removeAttribute("aria-invalid"));
}

function showError(el: Ctl, msg: string) {
  el.setAttribute("aria-invalid", "true");
  const { node, inside } = errorHost(el);
  const scope = inside ? node : node.parentElement;
  if (scope?.querySelector(".field-error:not([data-auto-error])")) return; // a server error is already rendered by <Field>
  const span = document.createElement("span");
  span.className = "field-error";
  span.setAttribute("role", "alert");
  span.dataset.autoError = el.name;
  span.textContent = msg;
  if (inside) node.appendChild(span);
  else node.insertAdjacentElement("afterend", span);
  const clear = () => {
    el.removeAttribute("aria-invalid");
    span.remove();
  };
  el.addEventListener("input", clear, { once: true });
  el.addEventListener("change", clear, { once: true });
}

function controls(form: HTMLFormElement): Ctl[] {
  return Array.from(form.elements).filter((e): e is Ctl => (e instanceof HTMLInputElement || e instanceof HTMLSelectElement || e instanceof HTMLTextAreaElement) && e.type !== "hidden" && !e.disabled);
}

/** Validates with the browser's rules but shows our own inline messages. Returns the number of problems. */
function validateForm(form: HTMLFormElement): number {
  clearAutoErrors(form);
  const seen = new Set<string>();
  let first: Ctl | null = null;
  let n = 0;
  for (const el of controls(form)) {
    if (el.checkValidity()) continue;
    if (el.type === "radio" && seen.has(el.name)) continue;
    seen.add(el.name);
    showError(el, messageFor(el));
    first ??= el;
    n++;
  }
  if (first) {
    first.scrollIntoView({ block: "center", behavior: "smooth" });
    first.focus({ preventScroll: true });
  }
  return n;
}

/**
 * Form bound to a server action returning ActionResult. Shows the error / success message
 * and exposes field errors to children via render prop.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  onSuccess,
  closeOnSuccess,
  keepOnError,
  inlineErrors,
}: {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  children: ReactNode | ((state: ActionResult) => ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
  closeOnSuccess?: boolean;
  /** Keep what was typed when the server returns an error (React clears a form after every submit). For long forms. */
  keepOnError?: boolean;
  /** Leave out the message box when the error is already shown under its field. For one-line forms in small cards. */
  inlineErrors?: boolean;
}) {
  const failed = useRef(false);
  // Toast straight from the submit handler: the form (e.g. a "Record" pop-up) is often removed by the refresh
  // that follows a successful save, so it can't wait for its own re-render to announce success.
  const [state, formAction] = useActionState(async (prev: ActionResult, fd: FormData) => {
    const res = await action(prev, fd);
    failed.current = !!res?.error;
    if (res?.ok) toast(res.message ?? "Saved successfully.");
    return res;
  }, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const closeModal = useContext(ModalCloseContext);
  const [clientErrors, setClientErrors] = useState(0);
  useEffect(() => {
    const form = ref.current;
    if (state?.ok) {
      if (form) clearAutoErrors(form);
      if (resetOnSuccess) form?.reset();
      onSuccess?.();
      if (closeOnSuccess) closeModal?.();
    }
    // show server-side field errors next to their inputs (works for every form)
    if (form && state?.fieldErrors) {
      clearAutoErrors(form);
      let first: Ctl | null = null;
      for (const [name, msg] of Object.entries(state.fieldErrors)) {
        const el = form.elements.namedItem(name);
        const ctl = (el instanceof RadioNodeList ? el[0] : el) as Ctl | null;
        if (ctl && "setAttribute" in ctl) {
          showError(ctl, msg);
          first ??= ctl;
        }
      }
      first?.focus();
    }
  }, [state, resetOnSuccess, onSuccess, closeOnSuccess, closeModal]);
  return (
    <form
      ref={ref}
      action={formAction}
      className={className}
      noValidate
      onReset={(e) => {
        if (keepOnError && failed.current) e.preventDefault();
      }}
      onSubmit={(e) => {
        const n = validateForm(e.currentTarget);
        setClientErrors(n);
        if (n) e.preventDefault();
      }}
    >
      {inlineErrors && (clientErrors > 0 || state?.fieldErrors) ? null : clientErrors > 0 ? (
        <FormMessage
          title={clientErrors === 1 ? "1 field needs attention" : `${clientErrors} fields need attention`}
          state={{ error: "Please complete the highlighted fields below and try again." }}
          onClose={() => setClientErrors(0)}
        />
      ) : (
        // success is shown as a toast (it survives modals closing and page changes); errors stay inline
        <FormMessage state={state?.ok ? undefined : state} />
      )}
      {typeof children === "function" ? children(state) : children}
    </form>
  );
}

export function FormMessage({ state, onClose, title }: { state: ActionResult; onClose?: () => void; title?: string }) {
  const [hidden, setHidden] = useState<ActionResult>(undefined);
  if (!state || hidden === state) return null;
  const close = () => {
    setHidden(state);
    onClose?.();
  };
  const err = !!state.error;
  if (!state.error && !(state.ok && state.message)) return null;
  const count = state.fieldErrors ? Object.keys(state.fieldErrors).length : 0;
  return (
    <div
      role={err ? "alert" : "status"}
      className={cn(
        "animate-pop relative mb-4 flex items-start gap-3 overflow-hidden rounded-xl border py-2.5 pl-3 pr-9 text-[13px] shadow-sm",
        err ? "border-rose-200 bg-gradient-to-r from-rose-50 to-white text-rose-800" : "border-emerald-200 bg-gradient-to-r from-emerald-50 to-white text-emerald-800",
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1", err ? "bg-gradient-to-b from-rose-400 to-rose-600" : "bg-gradient-to-b from-emerald-400 to-emerald-600")} />
      <span className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white shadow", err ? "bg-gradient-to-br from-rose-400 to-rose-600" : "bg-gradient-to-br from-emerald-400 to-emerald-600")}>
        {err ? <CircleAlert className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
      </span>
      <div className="min-w-0">
        <p className="font-bold">{title ?? (err ? (count > 1 ? `${count} fields need attention` : "Couldn’t save") : "Saved")}</p>
        <p className="text-[12.5px] opacity-90">{err ? state.error : state.message}</p>
      </div>
      <button type="button" onClick={close} className="absolute right-2 top-2 rounded-md p-1 opacity-60 hover:bg-black/5 hover:opacity-100" aria-label="Dismiss">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/* ───────── confirmation dialog ───────── */
const DANGER = /\b(delete|remove|disable|deactivate|undo|cancel|reject|revert|reset|log ?out|clear)\b/i;

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  tone,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title?: string;
  message: ReactNode;
  confirmLabel?: string;
  tone?: "danger" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
  if (!open || typeof document === "undefined") return null;
  const t = tone ?? (typeof message === "string" && DANGER.test(message) ? "danger" : "primary");
  return createPortal(
    <div className="animate-fade fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div role="alertdialog" aria-modal="true" className="animate-pop w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/5">
        <div className={cn("h-1 w-full bg-gradient-to-r", t === "danger" ? "from-rose-400 via-rose-500 to-pink-500" : "from-brand-400 via-brand-600 to-violet-500")} />
        <div className="flex gap-3.5 p-5">
          <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg", t === "danger" ? "bg-gradient-to-br from-rose-400 to-rose-600 shadow-rose-500/30" : "bg-gradient-to-br from-brand-400 to-brand-700 shadow-brand-500/30")}>
            {t === "danger" ? <AlertTriangle className="h-5 w-5" /> : <HelpCircle className="h-5 w-5" />}
          </span>
          <div className="min-w-0 pt-0.5">
            <h3 className="text-[15px] font-bold text-ink">{title ?? (t === "danger" ? "Are you sure?" : "Please confirm")}</h3>
            <div className="mt-1 text-[13px] leading-relaxed text-muted">{message}</div>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-line bg-slate-50/70 px-5 py-3">
          <button type="button" onClick={onCancel} className={buttonClass("outline", "sm")}>
            Cancel
          </button>
          <button ref={okRef} type="button" onClick={onConfirm} className={buttonClass(t === "danger" ? "danger" : "primary", "sm")}>
            {confirmLabel ?? (t === "danger" ? "Yes, continue" : "Confirm")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Wraps any <form>: when `message` is set, submitting first asks for confirmation in a styled
 * dialog, then re-submits with the same submitter.
 */
export function ConfirmForm({ message, title, confirmLabel, tone, children, ...rest }: React.ComponentProps<"form"> & { message?: string; title?: string; confirmLabel?: string; tone?: "danger" | "primary" }) {
  const ref = useRef<HTMLFormElement>(null);
  const ok = useRef(false);
  const submitter = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <form
        ref={ref}
        {...rest}
        onSubmit={(e) => {
          if (message && !ok.current) {
            e.preventDefault();
            submitter.current = (e.nativeEvent as SubmitEvent).submitter ?? null;
            setOpen(true);
            return;
          }
          ok.current = false;
          rest.onSubmit?.(e);
        }}
      >
        {children}
      </form>
      <ConfirmDialog
        open={open}
        title={title}
        message={message ?? ""}
        confirmLabel={confirmLabel}
        tone={tone}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          ok.current = true;
          ref.current?.requestSubmit(submitter.current as HTMLButtonElement | null);
        }}
      />
    </>
  );
}

/** Small inline form for one-click actions (delete, toggle) with optional confirm prompt. */
export function InlineAction({
  action,
  children,
  confirm,
  className,
  hidden,
  btn,
  title,
}: {
  action: (fd: FormData) => Promise<void>;
  children: ReactNode;
  confirm?: string;
  className?: string;
  hidden?: Record<string, string | number>;
  /** When set, children are wrapped in a submit button with this class. */
  btn?: string;
  title?: string;
}) {
  return (
    <ConfirmForm action={action} className={className ?? "inline"} message={confirm}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {btn !== undefined ? (
        <button type="submit" className={btn} title={title}>
          {children}
        </button>
      ) : (
        children
      )}
    </ConfirmForm>
  );
}
