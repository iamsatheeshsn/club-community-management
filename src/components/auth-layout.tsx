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
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 via-page to-indigo-50 p-4">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl shadow-brand-900/10 md:grid-cols-2">
        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-700 p-10 text-white md:flex">
          <div>
            <div className="flex items-center gap-3">
              <AppLogo className="h-12 w-12" />
              <div>
                <p className="text-2xl font-extrabold tracking-tight">{APP_NAME}</p>
                <p className="text-xs text-blue-200">Club & Community Management Platform</p>
              </div>
            </div>
            {badge && <span className="mt-6 inline-block rounded-full bg-white/15 px-4 py-1 text-xs font-semibold">{badge}</span>}
            <h1 className="mt-6 text-3xl font-extrabold leading-tight">{heading}</h1>
            <p className="mt-3 max-w-sm text-sm text-blue-100/90">{text}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {feats.map(([Icon, l]) => (
                <span key={l} className="flex flex-col items-center gap-1 rounded-xl bg-white/10 px-3 py-2 text-[11px] font-medium">
                  <Icon className="h-4.5 w-4.5" />
                  {l}
                </span>
              ))}
            </div>
          </div>
          <CommunityScene className="mt-8 w-full text-sky-200" />
        </div>
        <div className="p-8 sm:p-12">{right}</div>
      </div>
    </div>
  );
}
