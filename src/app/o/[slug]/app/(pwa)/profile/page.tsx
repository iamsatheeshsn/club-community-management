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
      <div className="relative flex flex-col items-center overflow-hidden rounded-[28px] bg-gradient-to-br from-navy-950 via-brand-700 to-violet-600 p-6 text-center text-white shadow-xl shadow-brand-900/25">
        <div className="bg-dots-white absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        <span className="glow-orb -right-10 -top-10 h-40 w-40 bg-sky-400/40" />
        <span className="glow-orb -bottom-14 -left-10 h-40 w-40 bg-fuchsia-500/30" />
        <Avatar src={fileUrl(m.photoFileId)} name={m.name} size={88} className="relative shadow-xl ring-4 ring-white/25" />
        <h2 className="relative mt-3 text-xl font-extrabold tracking-tight">{m.name}</h2>
        <p className="relative text-xs text-blue-100">
          {m.membershipCode}
          {category && ` · ${category.name}`}
        </p>
        {roles.length > 0 && <p className="relative mt-1 text-xs font-semibold text-amber-200">{roles.map((r) => `${r.designation}, ${r.committee.name}`).join(" · ")}</p>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="Member QR code" className="relative mt-4 h-28 w-28 rounded-2xl bg-white p-1.5 shadow-lg" />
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
      <div className="mt-4 divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line/50">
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
