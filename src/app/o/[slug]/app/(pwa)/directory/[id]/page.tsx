import { notFound } from "next/navigation";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { Avatar } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ageFrom } from "@/lib/format";
import { fileUrl } from "@/lib/storage";

export const metadata = { title: "Member" };

export default async function DirectoryMember({ params }: PageProps<"/o/[slug]/app/directory/[id]">) {
  const { slug, id } = await params;
  const { org, member: me } = await requireMember(slug);
  const m = await db.member.findFirst({
    where: { id: Number(id) || 0, orgId: org.id, status: "ACTIVE" },
    include: { category: true, committeeRoles: { where: { committee: { deactivatedAt: null } }, include: { committee: true } } },
  });
  if (!m) notFound();
  const self = m.id === me.id;
  const wa = (m.whatsapp || m.mobile).replace(/[^0-9]/g, "");
  const rows: [string, string | number | null | undefined][] = [
    ["Member ID", m.membershipCode],
    ["Category", m.category?.name],
    ["Nickname", m.nickname],
    ["Age", ageFrom(m.dob) ?? undefined],
    ["Blood Group", m.bloodGroup],
    ["Locality", m.locality],
    ["Occupation", [m.occupation, m.company].filter(Boolean).join(", ")],
    ["Qualification", m.qualification],
    ["Skills", m.skills],
  ];
  if (self) {
    rows.push(["Emergency Contact", [m.emergencyContactName, m.emergencyContactNumber].filter(Boolean).join(" · ")], ["Medical Condition", m.medicalCondition], ["Allergy", m.allergy], ["Medication", m.medication]);
  }
  return (
    <>
      <MobileTitle title="Member Profile" back={`/o/${slug}/app/directory`} />
      <div className="flex flex-col items-center rounded-3xl bg-white p-5 text-center shadow-card ring-1 ring-line/50">
        <Avatar src={fileUrl(m.photoFileId)} name={m.name} size={88} />
        <h2 className="mt-3 text-lg font-bold text-navy-900">{m.name}</h2>
        {m.committeeRoles.length > 0 && <p className="text-xs font-semibold text-brand-600">{m.committeeRoles.map((r) => `${r.designation}, ${r.committee.name}`).join(" · ")}</p>}
        <div className="mt-4 grid w-full grid-cols-3 gap-2">
          <a href={`tel:${m.mobile}`} className="flex flex-col items-center gap-1 rounded-2xl bg-emerald-50 py-3 text-xs font-semibold text-emerald-700">
            <Phone className="h-5 w-5" /> Call
          </a>
          <a href={`https://wa.me/${wa.length === 10 ? `91${wa}` : wa}`} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-1 rounded-2xl bg-green-50 py-3 text-xs font-semibold text-green-700">
            <MessageCircle className="h-5 w-5" /> WhatsApp
          </a>
          {m.email ? (
            <a href={`mailto:${m.email}`} className="flex flex-col items-center gap-1 rounded-2xl bg-sky-50 py-3 text-xs font-semibold text-sky-700">
              <Mail className="h-5 w-5" /> Email
            </a>
          ) : (
            <span className="flex flex-col items-center gap-1 rounded-2xl bg-slate-50 py-3 text-xs font-semibold text-slate-400">
              <Mail className="h-5 w-5" /> Email
            </span>
          )}
        </div>
      </div>
      <dl className="mt-4 divide-y divide-line rounded-3xl bg-white px-4 shadow-card ring-1 ring-line/50">
        {rows
          .filter(([, v]) => v !== null && v !== undefined && v !== "")
          .map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-3 text-sm">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right font-medium text-navy-900">{v}</dd>
            </div>
          ))}
      </dl>
    </>
  );
}
