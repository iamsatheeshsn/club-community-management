import Link from "next/link";
import { ConfirmForm } from "@/components/form";
import QRCode from "qrcode";
import { ChevronRight, CircleCheck, KeyRound, LogOut, UserPen } from "lucide-react";
import { Avatar } from "@/components/ui";
import { InstallAppButton } from "@/components/install-app";
import { homeIconUrl } from "@/lib/club-icon";
import { PushSettings } from "@/components/push-controls";
import { pushPublicKey } from "@/lib/push";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ageFrom, fmtDate } from "@/lib/format";
import { profileProgress } from "@/lib/member-fields";
import { fileUrl } from "@/lib/storage";
import { memberLogout } from "@/server/auth";

export const metadata = { title: "My Profile" };

export default async function Profile({ params }: PageProps<"/o/[slug]/app/profile">) {
  const { slug } = await params;
  const { org, member: m } = await requireMember(slug);
  const [category, roles, qr, publicKey] = await Promise.all([
    m.categoryId ? db.memberCategory.findUnique({ where: { id: m.categoryId } }) : null,
    db.committeeMember.findMany({ where: { memberId: m.id }, include: { committee: true } }),
    QRCode.toDataURL(`${org.slug}:${m.membershipCode}`, { margin: 1, width: 200 }),
    pushPublicKey(),
  ]);
  const progress = profileProgress(m);
  const sections: [string, [string, string | number | null | undefined][]][] = [
    [
      "Personal",
      [
        ["Nickname", m.nickname],
        ["Date of Birth", m.dob ? `${fmtDate(m.dob)} (${ageFrom(m.dob)} yrs)` : null],
        ["Gender", m.gender],
        ["Blood Group", m.bloodGroup],
        ["Marital Status", m.maritalStatus],
        ["Spouse", m.spouseName],
        ["Children", m.children],
      ],
    ],
    [
      "Contact",
      [
        ["Mobile", m.mobile],
        ["WhatsApp", m.whatsapp],
        ["Email", m.email],
        ["Address", m.address],
        ["Locality", m.locality],
        ["Emergency Contact", [m.emergencyContactName, m.emergencyContactNumber].filter(Boolean).join(" · ")],
      ],
    ],
    [
      "Professional",
      [
        ["Occupation", m.occupation],
        ["Company", m.company],
        ["Qualification", m.qualification],
        ["Skills", m.skills],
      ],
    ],
    [
      "Medical (private)",
      [
        ["Condition", m.medicalCondition],
        ["Allergy", m.allergy],
        ["Medication", m.medication],
      ],
    ],
  ];
  return (
    <>
      <div className="hero-band mb-3 rounded-2xl p-3.5">
        <span className="glow-orb -right-10 -top-10 h-36 w-36 bg-white/20" />
        <p className="relative text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">My Profile</p>
        <div className="relative mt-2 flex items-center gap-3">
          <Avatar src={fileUrl(m.photoFileId)} name={m.name} size={56} className="shadow-lg ring-2 ring-white/30" />
          <div className="min-w-0 flex-1">
            <h1 className="line-clamp-2 [overflow-wrap:anywhere] text-base font-extrabold leading-tight tracking-tight">{m.name}</h1>
            <p className="line-clamp-2 text-[11px] text-white/75">
              {m.membershipCode}
              {category && ` · ${category.name}`}
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Member QR code" className="h-16 w-16 shrink-0 rounded-xl bg-white p-1 shadow-lg" />
        </div>
        {/* committee roles get the full card width, one per line, so long (bilingual) titles are never cut */}
        {roles.length > 0 && (
          <ul className="relative mt-2.5 space-y-1 border-t border-white/15 pt-2.5">
            {roles.map((r, i) => (
              <li key={i} className="text-[11px] leading-snug">
                <span className="font-semibold text-amber-200">{r.designation}</span>
                <span className="text-white/70"> · {r.committee.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* self-service: the member completes and corrects their own details */}
      <section className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-line/50">
        {progress.missing.length > 0 ? (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-bold text-navy-900">Complete your profile</h2>
              <span className="text-sm font-extrabold text-brand-700">{progress.percent}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Profile completed" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-violet-500" style={{ width: `${progress.percent}%` }} />
            </div>
            <p className="mt-2 text-xs text-muted">
              Still to add: {progress.missing.slice(0, 4).join(", ")}
              {progress.missing.length > 4 && ` and ${progress.missing.length - 4} more`}
            </p>
          </>
        ) : (
          <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
            <CircleCheck className="h-5 w-5" /> Your profile is complete
          </p>
        )}
        <Link href={`/o/${slug}/app/profile/edit`} className="mt-3 flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-bold text-white shadow-md shadow-brand-600/25 active:bg-brand-700">
          <UserPen className="h-4.5 w-4.5" /> Edit Profile
        </Link>
      </section>
      {sections.map(([title, rows]) => {
        const shown = rows.filter(([, v]) => v !== null && v !== undefined && v !== "");
        if (!shown.length) return null;
        return (
          <section key={title} className="mt-4">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{title}</h3>
            <dl className="divide-y divide-line rounded-2xl bg-white px-4 shadow-card ring-1 ring-line/50">
              {shown.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-3 text-sm">
                  <dt className="text-muted">{k}</dt>
                  <dd className="text-right font-medium text-navy-900">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
      <p className="mt-3 text-xs text-muted">Your membership ID, mobile number, category and membership status are managed by your club admin.</p>
      <div className="mt-4 space-y-2">
        <InstallAppButton variant="card" appName={org.name} icon={homeIconUrl(org, "192.png")} />
        <PushSettings slug={slug} publicKey={publicKey} clubOff={!org.pushEnabled} />
      </div>
      <div className="mt-4 divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line/50">
        <Link href={`/o/${slug}/app/pin`} className="flex items-center gap-3 p-4 text-sm font-semibold text-navy-900">
          <KeyRound className="h-5 w-5 text-brand-600" /> <span className="flex-1">Change Password</span> <ChevronRight className="h-4 w-4 text-muted" />
        </Link>
        <ConfirmForm action={memberLogout} title="Log out?" message="You will need your mobile number and password to sign in again." confirmLabel="Log out" tone="primary">
          <button className="flex w-full items-center gap-3 p-4 text-sm font-semibold text-rose-600">
            <LogOut className="h-5 w-5" /> Logout
          </button>
        </ConfirmForm>
      </div>
    </>
  );
}
