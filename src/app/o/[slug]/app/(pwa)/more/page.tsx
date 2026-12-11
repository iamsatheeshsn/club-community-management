import Link from "next/link";
import { ConfirmForm } from "@/components/form";
import { BadgeCheck, BookOpen, CalendarClock, ChevronRight, KeyRound, LogOut, Users, UsersRound, Wallet } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { InstallAppButton } from "@/components/install-app";
import { PushSettings } from "@/components/push-controls";
import { pushPublicKey } from "@/lib/push";
import { requireMember } from "@/lib/auth/session";
import { memberLogout } from "@/server/auth";

export const metadata = { title: "More" };

export default async function More({ params }: PageProps<"/o/[slug]/app/more">) {
  const { slug } = await params;
  const { org } = await requireMember(slug);
  const publicKey = await pushPublicKey();
  const base = `/o/${slug}/app`;
  const items = [
    { href: `${base}/directory`, label: "Member Directory", icon: Users, cls: "bg-violet-50 text-violet-600" },
    { href: `${base}/meetings`, label: "Meetings", icon: CalendarClock, cls: "bg-amber-50 text-amber-600" },
    { href: `${base}/committees`, label: "Committees", icon: UsersRound, cls: "bg-emerald-50 text-emerald-600" },
    ...(org.ledgerVisibleToMembers ? [{ href: `${base}/ledger`, label: "Financial Ledger", icon: BookOpen, cls: "bg-sky-50 text-sky-600" }] : []),
    { href: `${base}/membership`, label: "Membership", icon: BadgeCheck, cls: "bg-blue-50 text-blue-600" },
    { href: `${base}/payments`, label: "My Payments", icon: Wallet, cls: "bg-rose-50 text-rose-600" },
    { href: `${base}/pin`, label: "Change PIN", icon: KeyRound, cls: "bg-slate-100 text-slate-600" },
  ];
  return (
    <>
      <MobileTitle title="More" back={base} />
      <div className="mb-3 space-y-2">
        <InstallAppButton variant="card" appName={org.name} />
        <PushSettings slug={slug} publicKey={publicKey} />
      </div>
      <div className="divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line/50">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className="flex items-center gap-3 p-4">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${i.cls}`}>
              <i.icon className="h-5 w-5" />
            </span>
            <span className="flex-1 text-sm font-semibold text-navy-900">{i.label}</span>
            <ChevronRight className="h-4 w-4 text-muted" />
          </Link>
        ))}
        <ConfirmForm action={memberLogout} title="Log out?" message="You will need your mobile number and PIN to sign in again." confirmLabel="Log out" tone="primary">
          <button className="flex w-full items-center gap-3 p-4 text-left">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <LogOut className="h-5 w-5" />
            </span>
            <span className="flex-1 text-sm font-semibold text-rose-600">Logout</span>
          </button>
        </ConfirmForm>
      </div>
    </>
  );
}
