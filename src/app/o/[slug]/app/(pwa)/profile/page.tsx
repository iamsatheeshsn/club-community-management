import Link from "next/link";
import { ConfirmForm } from "@/components/form";
import QRCode from "qrcode";
import { ChevronRight, KeyRound, LogOut } from "lucide-react";
import { Avatar } from "@/components/ui";
import { InstallAppButton } from "@/components/install-app";
import { PushSettings } from "@/components/push-controls";
import { pushPublicKey } from "@/lib/push";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ageFrom, fmtDate } from "@/lib/format";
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
      <p className="mt-3 text-xs text-muted">To update your details, contact your organization admin.</p>
      <div className="mt-4 space-y-2">
        <InstallAppButton variant="card" appName={org.name} />
        <PushSettings slug={slug} publicKey={publicKey} />
      </div>
      <div className="mt-4 divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line/50">
        <Link href={`/o/${slug}/app/pin`} className="flex items-center gap-3 p-4 text-sm font-semibold text-navy-900">
          <KeyRound className="h-5 w-5 text-brand-600" /> <span className="flex-1">Change PIN</span> <ChevronRight className="h-4 w-4 text-muted" />
        </Link>
        <ConfirmForm action={memberLogout} title="Log out?" message="You will need your mobile number and PIN to sign in again." confirmLabel="Log out" tone="primary">
          <button className="flex w-full items-center gap-3 p-4 text-sm font-semibold text-rose-600">
            <LogOut className="h-5 w-5" /> Logout
          </button>
        </ConfirmForm>
      </div>
    </>
  );
}
