"use client";

import { createContext, useActionState, useContext, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { buttonClass, type BtnVariant } from "./ui";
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
}: {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  children: ReactNode | ((state: ActionResult) => ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
  closeOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const closeModal = useContext(ModalCloseContext);
  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.();
      if (closeOnSuccess) closeModal?.();
    }
  }, [state, resetOnSuccess, onSuccess, closeOnSuccess, closeModal]);
  return (
    <form ref={ref} action={formAction} className={className}>
      <FormMessage state={state} />
      {typeof children === "function" ? children(state) : children}
    </form>
  );
}

export function FormMessage({ state }: { state: ActionResult }) {
  if (!state) return null;
  if (state.error)
    return <div className="mb-4 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{state.error}</div>;
  if (state.ok && state.message)
    return <div className="mb-4 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{state.message}</div>;
  return null;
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
    <form
      action={action}
      className={className ?? "inline"}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {btn !== undefined ? (
        <button type="submit" className={btn} title={title}>
          {children}
        </button>
      ) : (
        children
      )}
    </form>
  );
}
