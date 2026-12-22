"use client";

import { useState, type ReactNode } from "react";
import { Eye, EyeOff, KeyRound, Lock, LogIn, Phone, RefreshCw, ShieldCheck, User } from "lucide-react";
import { ActionForm, SubmitButton } from "./form";
import type { ActionResult } from "@/lib/action";

type Act = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

function IconInput({ icon, ...rest }: { icon: ReactNode } & React.ComponentProps<"input">) {
  return (
    <div className="relative">
      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">{icon}</span>
      <input {...rest} className="h-12 w-full rounded-xl border border-line bg-slate-50/80 pl-11 pr-11 text-sm transition hover:border-slate-300 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100" />
    </div>
  );
}

function PasswordInput({ name, placeholder, icon, isNew }: { name: string; placeholder: string; icon?: ReactNode; isNew?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">{icon ?? <Lock className="h-4.5 w-4.5" />}</span>
      <input name={name} type={show ? "text" : "password"} placeholder={placeholder} required autoComplete={isNew ? "new-password" : "current-password"} minLength={isNew ? 6 : undefined} maxLength={isNew ? 64 : undefined} aria-label={placeholder} className="h-12 w-full rounded-xl border border-line bg-slate-50/80 pl-11 pr-11 text-sm transition hover:border-slate-300 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100" />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink" aria-label="Toggle password">
        {show ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
      </button>
    </div>
  );
}

function Captcha() {
  const [n, setN] = useState(0);
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/captcha?n=${n}`} alt="Captcha" width={160} height={48} className="h-12 rounded-xl border border-line" />
        <button type="button" onClick={() => setN((x) => x + 1)} className="flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-white text-brand-600 hover:bg-brand-50" aria-label="New captcha">
          <RefreshCw className="h-4.5 w-4.5" />
        </button>
      </div>
      <IconInput icon={<ShieldCheck className="h-4.5 w-4.5" />} name="captcha" placeholder="Enter captcha" required autoComplete="off" />
    </div>
  );
}

export function CredentialLoginForm({ action, remember, extra }: { action: Act; remember?: boolean; extra?: ReactNode }) {
  return (
    <ActionForm action={action} className="space-y-4">
      <IconInput icon={<User className="h-4.5 w-4.5" />} name="username" placeholder="Username" required autoComplete="username" />
      <PasswordInput name="password" placeholder="Password" />
      <Captcha />
      {remember && (
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" name="remember" className="h-4 w-4 rounded border-line accent-brand-600" /> Remember me
        </label>
      )}
      <SubmitButton size="lg" className="h-12 w-full rounded-xl" pendingText="Signing in…">
        Sign In <LogIn className="h-4.5 w-4.5" />
      </SubmitButton>
      {extra}
    </ActionForm>
  );
}

export function ChangePasswordPublicForm({ action }: { action: Act }) {
  return (
    <ActionForm action={action} className="space-y-4" resetOnSuccess>
      <IconInput icon={<User className="h-4.5 w-4.5" />} name="username" placeholder="Username" required />
      <PasswordInput name="current" placeholder="Current password" />
      <PasswordInput name="next" placeholder="New password (min 8 characters)" icon={<KeyRound className="h-4.5 w-4.5" />} />
      <PasswordInput name="confirm" placeholder="Confirm new password" icon={<KeyRound className="h-4.5 w-4.5" />} />
      <SubmitButton size="lg" className="h-12 w-full">
        Change Password
      </SubmitButton>
    </ActionForm>
  );
}

export function MemberLoginForm({ action }: { action: Act }) {
  return (
    <ActionForm action={action} className="space-y-4">
      <IconInput icon={<Phone className="h-4.5 w-4.5" />} name="mobile" inputMode="tel" placeholder="Mobile Number" required autoComplete="tel" />
      <PasswordInput name="password" placeholder="Password" />
      <SubmitButton size="lg" className="h-12 w-full rounded-xl" pendingText="Logging in…">
        Login
      </SubmitButton>
    </ActionForm>
  );
}

/** Member app: set the first password, or change it (then the current one is asked too). */
export function MemberPasswordForm({ action, askCurrent }: { action: Act; askCurrent: boolean }) {
  return (
    <ActionForm action={action} className="space-y-4">
      {askCurrent && <PasswordInput name="current" placeholder="Current password" />}
      <PasswordInput name="password" placeholder="New password" icon={<KeyRound className="h-4.5 w-4.5" />} isNew />
      <PasswordInput name="confirm" placeholder="Confirm new password" icon={<KeyRound className="h-4.5 w-4.5" />} isNew />
      <SubmitButton size="lg" className="h-12 w-full">
        Save Password
      </SubmitButton>
    </ActionForm>
  );
}
