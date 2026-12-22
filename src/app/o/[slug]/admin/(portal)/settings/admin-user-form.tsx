"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, Eye, EyeOff, RefreshCw, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { Card, Field, Input, buttonClass } from "@/components/ui";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/format";
import { ACTIONS, MODULES, type Action } from "@/lib/permissions";

type Values = { name?: string; username?: string; mobile?: string; full?: boolean; perms?: string[] };

/** Readable, unambiguous random password: no 0/O, 1/l/I. */
function generatePassword(len = 12) {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "@#$%&*!?"];
  const all = sets.join("");
  const rnd = (n: number) => {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] % n;
  };
  const chars = sets.map((s) => s[rnd(s.length)]);
  while (chars.length < len) chars.push(all[rnd(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

const ALL_CAPS = MODULES.flatMap((m) => m.features.flatMap((f) => f.actions.map((a) => `${f.key}:${a}`)));

export function AdminUserForm({
  action,
  values,
  isNew,
  isSelf,
  canGrantFull,
  grantable,
  cancelHref,
}: {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  values?: Values;
  isNew: boolean;
  /** editing your own account: permissions are shown read-only */
  isSelf?: boolean;
  /** only full-access administrators can give full access */
  canGrantFull: boolean;
  /** capabilities this admin may hand out (null = everything) */
  grantable: string[] | null;
  cancelHref: string;
}) {
  const [full, setFull] = useState(values?.full ?? false);
  const [perms, setPerms] = useState<Set<string>>(new Set(values?.perms ?? []));
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  const locked = !!isSelf;
  const allowed = (cap: string) => !locked && (grantable === null || grantable.includes(cap));

  const update = (caps: string[], on: boolean) =>
    setPerms((prev) => {
      const next = new Set(prev);
      for (const c of caps) {
        if (!allowed(c)) continue;
        const [f, a] = c.split(":");
        if (on) {
          next.add(c);
          if (a !== "view") next.add(`${f}:view`); // create / edit / delete need view
        } else {
          next.delete(c);
          if (a === "view") for (const x of ACTIONS) next.delete(`${f}:${x.key}`); // no view → nothing else
        }
      }
      return next;
    });
  const state = (caps: string[]) => {
    const n = caps.filter((c) => perms.has(c)).length;
    return n === 0 ? "none" : n === caps.length ? "all" : "some";
  };

  const gen = () => {
    const p = generatePassword();
    setPw(p);
    setConfirm(p);
    setShow(true);
    setCopied(false);
  };
  const copy = async () => {
    await navigator.clipboard?.writeText(pw);
    setCopied(true);
  };

  return (
    <ActionForm action={action} className="space-y-4">
      <Card className="p-5">
        <h2 className="mb-4 text-sm font-bold">Account details</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Field label="Name" required>
            <Input name="name" defaultValue={values?.name} required maxLength={120} autoComplete="off" />
          </Field>
          <Field label="Username" required hint="Used to sign in · letters, numbers, . - _">
            <Input name="username" defaultValue={values?.username} required minLength={3} maxLength={60} pattern="[A-Za-z0-9._\-]{3,60}" autoComplete="off" />
          </Field>
          <Field label="Mobile Number">
            <Input name="mobile" type="tel" inputMode="tel" defaultValue={values?.mobile} maxLength={15} pattern="\+?[0-9 ]{10,15}" placeholder="10-digit mobile" />
          </Field>
          <Field label={isNew ? "Password" : "New Password"} required={isNew} hint={isNew ? "At least 8 characters" : "Leave blank to keep the current password"}>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input name="password" type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} required={isNew} minLength={8} maxLength={100} autoComplete="new-password" className="pr-9" />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 grid w-9 place-items-center text-muted hover:text-ink" aria-label={show ? "Hide password" : "Show password"}>
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button type="button" onClick={gen} className={buttonClass("soft", "md")} title="Generate a strong password">
                <RefreshCw className="h-4 w-4" /> Generate
              </button>
            </div>
            {pw && show && (
              <button type="button" onClick={copy} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline">
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy password"}
              </button>
            )}
          </Field>
          <Field label="Confirm Password" required={isNew || !!pw}>
            <Input name="confirm" type={show ? "text" : "password"} value={confirm} onChange={(e) => setConfirm(e.target.value)} required={isNew || !!pw} maxLength={100} autoComplete="new-password" />
            {confirm && pw !== confirm && <span className="block text-xs font-semibold text-rose-600">Passwords do not match</span>}
          </Field>
        </div>
      </Card>

      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold">Feature permissions</h2>
            <p className="text-xs text-muted">{locked ? "You cannot change your own permissions. Ask another administrator." : "Tick what this admin user can see and do. Create, Edit and Deactivate include View."}</p>
          </div>
          <input type="hidden" name="access" value={full ? "full" : "custom"} />
          <div className="seg inline-flex gap-1 rounded-xl bg-slate-100 p-1">
            {[
              { v: true, label: "Full access", icon: ShieldCheck, disabled: locked || !canGrantFull },
              { v: false, label: "Selected permissions", icon: SlidersHorizontal, disabled: locked },
            ].map((o) => (
              <button
                key={o.label}
                type="button"
                disabled={o.disabled && full !== o.v}
                onClick={() => setFull(o.v)}
                className={cn("inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50", full === o.v ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink")}
              >
                <o.icon className="h-3.5 w-3.5" /> {o.label}
              </button>
            ))}
          </div>
        </div>

        {full ? (
          <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-200">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
            <p>
              <b>Full access</b> – an organization administrator. Can see and change everything, including settings and other admin users, and every feature added later.
            </p>
          </div>
        ) : (
          <>
            {!locked && (
              <div className="mb-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => update(ALL_CAPS, true)} className={buttonClass("outline", "sm")}>
                  Select All
                </button>
                <button type="button" onClick={() => update(ALL_CAPS, false)} className={buttonClass("outline", "sm")}>
                  Deselect All
                </button>
                <button type="button" onClick={() => update(ALL_CAPS.filter((c) => c.endsWith(":view")), true)} className={buttonClass("ghost", "sm")}>
                  View only
                </button>
              </div>
            )}
            {perms.size > 0 && [...perms].map((c) => <input key={c} type="hidden" name="p" value={c} />)}
            <div className="overflow-x-auto rounded-2xl ring-1 ring-line">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-muted">
                    <th className="px-4 py-2.5 text-left">Module / Feature</th>
                    {ACTIONS.map((a) => (
                      <th key={a.key} className="w-24 px-2 py-2.5 text-center">
                        {a.label}
                      </th>
                    ))}
                    <th className="w-20 px-2 py-2.5 text-center">All</th>
                  </tr>
                </thead>
                {MODULES.map((m) => {
                  const modCaps = m.features.flatMap((f) => f.actions.map((a) => `${f.key}:${a}`));
                  return (
                    <tbody key={m.key} className="border-t border-line">
                      <tr className="bg-brand-50/50">
                        <td className="px-4 py-2 text-xs font-bold uppercase tracking-wide text-brand-700">{m.label}</td>
                        {ACTIONS.map((a) => {
                          const caps = m.features.filter((f) => (f.actions as readonly Action[]).includes(a.key)).map((f) => `${f.key}:${a.key}`);
                          return (
                            <td key={a.key} className="px-2 py-2 text-center">
                              <Tick caps={caps} state={state(caps)} onChange={update} disabled={locked} label={`${m.label}: ${a.label} for all features`} />
                            </td>
                          );
                        })}
                        <td className="px-2 py-2 text-center">
                          <Tick caps={modCaps} state={state(modCaps)} onChange={update} disabled={locked} label={`${m.label}: everything`} />
                        </td>
                      </tr>
                      {m.features.map((f) => {
                        const fCaps = f.actions.map((a) => `${f.key}:${a}`);
                        return (
                          <tr key={f.key} className="border-t border-line/60 hover:bg-slate-50/60">
                            <td className="px-4 py-2.5 pl-7">
                              <div className="font-semibold">{f.label}</div>
                              <div className="text-xs text-muted">{f.hint}</div>
                            </td>
                            {ACTIONS.map((a) => {
                              const cap = `${f.key}:${a.key}`;
                              const has = (f.actions as readonly Action[]).includes(a.key);
                              return (
                                <td key={a.key} className="px-2 py-2.5 text-center">
                                  {has ? <Tick caps={[cap]} state={perms.has(cap) ? "all" : "none"} onChange={update} disabled={!allowed(cap)} label={`${f.label}: ${a.label}`} /> : <span className="text-xs text-slate-300">–</span>}
                                </td>
                              );
                            })}
                            <td className="px-2 py-2.5 text-center">
                              <Tick caps={fCaps} state={state(fCaps)} onChange={update} disabled={locked} label={`${f.label}: everything`} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  );
                })}
              </table>
            </div>
            {!locked && perms.size === 0 && <p className="mt-2 text-xs font-semibold text-amber-700">No permissions ticked: this user will only see the dashboard and their own account.</p>}
          </>
        )}
      </Card>

      <div className="flex justify-end gap-2">
        <Link href={cancelHref} className={buttonClass("outline")}>
          Cancel
        </Link>
        <SubmitButton>{isNew ? "Create Admin User" : "Save Changes"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

function Tick({ caps, state, onChange, disabled, label }: { caps: string[]; state: "none" | "some" | "all"; onChange: (caps: string[], on: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      title={label}
      disabled={disabled || caps.length === 0}
      checked={state === "all"}
      ref={(el) => {
        if (el) el.indeterminate = state === "some";
      }}
      onChange={(e) => onChange(caps, e.target.checked)}
      className="h-4 w-4 cursor-pointer rounded border-slate-300 accent-brand-600 disabled:cursor-not-allowed disabled:opacity-40"
    />
  );
}
