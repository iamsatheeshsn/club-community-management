import type { ReactNode } from "react";
import { CalendarDays, IndianRupee, Megaphone, Trophy, Users } from "lucide-react";
import { AppLogo } from "./admin-shell";
import { APP_NAME } from "@/lib/constants";

export function CommunityScene({ className = "" }: { className?: string }) {
  // Original decorative scene: hills, trees and a row of people (simple shapes).
  return (
    <svg viewBox="0 0 400 140" className={className} aria-hidden>
      <path d="M0 110 Q 80 70 160 100 T 320 90 T 400 100 V140 H0Z" fill="currentColor" opacity="0.18" />
      <circle cx="40" cy="78" r="22" fill="currentColor" opacity="0.25" />
      <rect x="37" y="86" width="6" height="30" fill="currentColor" opacity="0.3" />
      <circle cx="362" cy="74" r="26" fill="currentColor" opacity="0.25" />
      <rect x="359" y="84" width="6" height="34" fill="currentColor" opacity="0.3" />
      {[120, 155, 190, 225, 260].map((x, i) => (
        <g key={x} opacity={0.55 + (i === 2 ? 0.3 : 0)}>
          <circle cx={x} cy={i === 2 ? 72 : 78} r={i === 2 ? 11 : 9} fill="currentColor" />
          <path d={`M${x - 16} 140 Q ${x - 16} ${i === 2 ? 88 : 94} ${x} ${i === 2 ? 88 : 94} Q ${x + 16} ${i === 2 ? 88 : 94} ${x + 16} 140Z`} fill="currentColor" />
        </g>
      ))}
    </svg>
  );
}

export function AuthSplit({ badge, heading, text, right }: { badge?: string; heading: string; text: string; right: ReactNode }) {
  const feats = [
    [Users, "Members"],
    [Megaphone, "Notices"],
    [IndianRupee, "Payments"],
    [CalendarDays, "Meetings"],
    [Trophy, "Events"],
  ] as const;
  const points = ["Role-based access for your committee", "Live finance ledger with receipts", "Member app with QR card & UPI payments"];
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-brand-50 via-page to-indigo-50 p-4">
      <span className="glow-orb -left-24 -top-24 h-96 w-96 bg-brand-300/30" />
      <span className="glow-orb -bottom-32 -right-24 h-96 w-96 bg-violet-300/30" />
      <div className="relative grid grid-cols-1 w-full max-w-5xl animate-rise overflow-hidden rounded-[28px] bg-white shadow-2xl shadow-brand-900/15 ring-1 ring-white md:grid-cols-2">
        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-navy-950 via-navy-800 to-brand-600 p-10 text-white md:flex">
          <div className="bg-grid-white absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_75%)]" />
          <span className="glow-orb -right-10 top-10 h-48 w-48 bg-sky-400/30" />
          <span className="glow-orb bottom-10 left-0 h-48 w-48 bg-violet-500/30" />
          <div className="relative">
            <div className="flex items-center gap-3">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur">
                <AppLogo className="h-10 w-10" />
              </span>
              <div>
                <p className="text-2xl font-extrabold tracking-tight">{APP_NAME}</p>
                <p className="text-xs text-blue-200">Club & Community Management Platform</p>
              </div>
            </div>
            {badge && <span className="mt-8 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1 text-xs font-semibold ring-1 ring-inset ring-white/20"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />{badge}</span>}
            <h1 className="mt-5 text-[32px] font-extrabold leading-tight tracking-tight">{heading}</h1>
            <p className="mt-3 max-w-sm text-sm text-blue-100/90">{text}</p>
            <ul className="mt-6 space-y-2.5 text-sm text-blue-50">
              {points.map((p) => (
                <li key={p} className="flex items-center gap-2.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300 ring-1 ring-emerald-300/40">✓</span>
                  {p}
                </li>
              ))}
            </ul>
            <div className="mt-7 grid grid-cols-5 gap-2">
              {feats.map(([Icon, l]) => (
                <span key={l} className="flex flex-col items-center gap-1.5 rounded-2xl bg-white/10 px-1 py-3 text-[11px] font-medium ring-1 ring-inset ring-white/10 backdrop-blur transition hover:bg-white/15">
                  <Icon className="h-5 w-5 text-sky-200" />
                  {l}
                </span>
              ))}
            </div>
          </div>
          <CommunityScene className="relative mt-8 w-full text-sky-200" />
        </div>
        <div className="relative p-8 sm:p-12">
          <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-500 via-violet-500 to-sky-400" />
          {right}
        </div>
      </div>
    </div>
  );
}
