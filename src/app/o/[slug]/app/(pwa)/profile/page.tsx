import Link from "next/link";
import QRCode from "qrcode";
import { ChevronRight, KeyRound, LogOut } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { Avatar } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ageFrom, fmtDate } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { memberLogout } from "@/server/auth";

export const metadata = { title: "My Profile" };

export default async function Profile({ params }: PageProps<"/o/[slug]/app/profile">) {
  const { slug } = await params;
  const { org, member: m } = await requireMember(slug);
  const [category, roles, qr] = await Promise.all([
    m.categoryId ? db.memberCategory.findUnique({ where: { id: m.categoryId } }) : null,
    db.committeeMember.findMany({ where: { memberId: m.id }, include: { committee: true } }),
    QRCode.toDataURL(`${org.slug}:${m.membershipCode}`, { margin: 1, width: 200 }),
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
      <MobileTitle title="My Profile" />
      <div className="flex flex-col items-center rounded-3xl bg-gradient-to-br from-navy-900 via-brand-700 to-brand-500 p-6 text-center text-white">
        <Avatar src={fileUrl(m.photoFileId)} name={m.name} size={88} className="ring-4 ring-white/30" />
        <h2 className="mt-3 text-lg font-bold">{m.name}</h2>
        <p className="text-xs text-blue-100">
          {m.membershipCode}
          {category && ` · ${category.name}`}
        </p>
        {roles.length > 0 && <p className="mt-1 text-xs font-semibold text-amber-200">{roles.map((r) => `${r.designation}, ${r.committee.name}`).join(" · ")}</p>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="Member QR code" className="mt-4 h-28 w-28 rounded-xl bg-white p-1.5" />
      </div>
      {sections.map(([title, rows]) => {
        const shown = rows.filter(([, v]) => v !== null && v !== undefined && v !== "");
        if (!shown.length) return null;
        return (
          <section key={title} className="mt-4">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{title}</h3>
            <dl className="divide-y divide-line rounded-2xl bg-white px-4 shadow-sm ring-1 ring-line/60">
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
      <div className="mt-4 divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line/60">
        <Link href={`/o/${slug}/app/pin`} className="flex items-center gap-3 p-4 text-sm font-semibold text-navy-900">
          <KeyRound className="h-5 w-5 text-brand-600" /> <span className="flex-1">Change PIN</span> <ChevronRight className="h-4 w-4 text-muted" />
        </Link>
        <form action={memberLogout}>
          <button className="flex w-full items-center gap-3 p-4 text-sm font-semibold text-rose-600">
            <LogOut className="h-5 w-5" /> Logout
          </button>
        </form>
      </div>
    </>
  );
}
