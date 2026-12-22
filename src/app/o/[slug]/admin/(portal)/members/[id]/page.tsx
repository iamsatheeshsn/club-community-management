import { notFound } from "next/navigation";
import { Pagination, paginate } from "@/components/list-tools";
import { CalendarCheck, KeyRound, Pencil } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/form";
import { Modal } from "@/components/client-bits";
import { Avatar, Card, CardHeader, DL, Field, Input, LinkButton, PageHeader, Pill, StatusPill, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { ageFrom, fmtDate, fmtDateTime, inr } from "@/lib/format";
import { payModeLabel } from "@/lib/constants";
import { fileUrl } from "@/lib/storage";
import { resetMemberPin } from "@/server/members";

export default async function MemberDetailPage({ params, searchParams }: PageProps<"/o/[slug]/admin/members/[id]">) {
  const { slug, id } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug, "members");
  const m = await db.member.findFirst({
    where: { id: Number(id) || 0, orgId: org.id },
    include: {
      category: true,
      // nested reads are not filtered automatically: leave out deactivated records (and those of deactivated events / committees)
      fees: { where: ACTIVE, include: { feePlan: true }, orderBy: { feePlan: { periodStart: "desc" } } },
      contributions: { where: ACTIVE, orderBy: { date: "desc" } },
      committeeRoles: { where: { committee: ACTIVE }, include: { committee: true } },
      registrations: { where: { ...ACTIVE, event: ACTIVE }, include: { event: true }, orderBy: { registeredAt: "desc" } },
    },
  });
  if (!m) notFound();
  const base = `/o/${slug}/admin/members`;

  const payRows = [
                  ...m.fees.map((f) => (
                    <tr key={`f${f.id}`}>
                      <Td>Membership</Td>
                      <Td>{f.feePlan.name}</Td>
                      <Td className="text-right">{inr(f.amount)}</Td>
                      <Td><StatusPill status={f.status} /></Td>
                      <Td className="text-muted">{f.paidOn ? `${fmtDate(f.paidOn)} · ${payModeLabel(f.mode)}` : "—"}</Td>
                    </tr>
                  )),
                  ...m.registrations.map((r) => (
                    <tr key={`r${r.id}`}>
                      <Td>Event</Td>
                      <Td>{r.event.name}</Td>
                      <Td className="text-right">{inr(r.event.amount)}</Td>
                      <Td><StatusPill status={r.paymentStatus} /></Td>
                      <Td className="text-muted">{r.paidAt ? `${fmtDateTime(r.paidAt)} · ${payModeLabel(r.mode)}` : r.referenceNo ? `Ref ${r.referenceNo}` : "—"}</Td>
                    </tr>
                  )),
                  ...m.contributions.map((c) => (
                    <tr key={`c${c.id}`}>
                      <Td>Contribution</Td>
                      <Td>{c.title}{c.purpose ? ` – ${c.purpose}` : ""}</Td>
                      <Td className="text-right">{inr(c.amount)}</Td>
                      <Td><StatusPill status={c.status} /></Td>
                      <Td className="text-muted">{fmtDate(c.date)} · {payModeLabel(c.mode)}</Td>
                    </tr>
                  )),
  ];
  const pgP = paginate(payRows, q, 8);

  return (
    <>
      <PageHeader
        title="Member Details"
        back={{ href: base, label: "Member Accounts" }}
        actions={
          can("members:edit") && (
            <>
              <Modal title={`Reset Password – ${m.name}`} variant="outline" trigger={<><KeyRound className="h-4 w-4" /> Reset Password</>}>
                <ActionForm action={resetMemberPin.bind(null, slug)} className="space-y-4">
                  <input type="hidden" name="id" value={m.id} />
                  <Field label="Temporary Password" required hint="At least 6 characters. The member must change it at next login.">
                    <Input name="password" autoComplete="off" minLength={6} maxLength={64} required />
                  </Field>
                  <SubmitButton className="w-full">Reset Password</SubmitButton>
                </ActionForm>
              </Modal>
              <LinkButton href={`${base}/${m.id}/edit`}>
                <Pencil className="h-4 w-4" /> Edit Member
              </LinkButton>
            </>
          )
        }
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="p-5">
          <div className="flex flex-col items-center text-center">
            <Avatar src={fileUrl(m.photoFileId)} name={m.name} size={112} className="ring-4 ring-brand-50" />
            <h2 className="mt-4 text-xl font-bold">{m.name}</h2>
            <p className="text-sm text-muted">ID: {m.membershipCode}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <StatusPill status={m.status} />
              {m.category && <Pill tone="violet">{m.category.name}</Pill>}
            </div>
            <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-sm text-emerald-700">
              <CalendarCheck className="h-4 w-4" /> Valid Till: <b>{fmtDate(m.validTill)}</b>
            </p>
          </div>
          <div className="mt-4">
            <DL
              cols={1}
              items={[
                ["Mobile", m.mobile],
                ["WhatsApp", m.whatsapp],
                ["Email", m.email],
                ["Address", [m.address, m.locality].filter(Boolean).join(", ")],
                ["Member since", fmtDate(m.joinedAt)],
                ["App Password", !m.pinHash ? "Not set yet" : m.mustChangePin ? "Temporary (must change)" : "Set by member"],
              ]}
            />
          </div>
        </Card>
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title="Personal & Professional" />
            <div className="p-4">
              <DL
                cols={3}
                items={[
                  ["Nickname", m.nickname],
                  ["Date of Birth", fmtDate(m.dob)],
                  ["Age", ageFrom(m.dob)?.toString()],
                  ["Gender", m.gender],
                  ["Blood Group", m.bloodGroup],
                  ["Marital Status", m.maritalStatus],
                  ["Spouse", m.spouseName],
                  ["Children", m.children?.toString()],
                  ["Occupation", m.occupation],
                  ["Company", m.company],
                  ["Qualification", m.qualification],
                  ["Skills", m.skills],
                ]}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="Emergency & Medical" />
            <div className="p-4">
              <DL
                cols={3}
                items={[
                  ["Emergency Contact", m.emergencyContactName],
                  ["Emergency Number", m.emergencyContactNumber],
                  ["Medical Condition", m.medicalCondition],
                  ["Allergy", m.allergy],
                  ["Current Medication", m.medication],
                  ["Notes", m.notes],
                ]}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="Payments" />
            <div className="p-4">
              <Table>
                <thead>
                  <tr>
                    <Th>Type</Th>
                    <Th>Details</Th>
                    <Th className="text-right">Amount</Th>
                    <Th>Status</Th>
                    <Th>Paid On / Mode</Th>
                  </tr>
                </thead>
                <tbody>
                  {pgP.items}
                  {m.fees.length + m.registrations.length + m.contributions.length === 0 && (
                    <tr>
                      <Td colSpan={5} className="text-center text-muted">No payment records yet.</Td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </div>
            <Pagination base={`/o/${slug}/admin/members/${m.id}`} params={q} total={pgP.total} page={pgP.page} size={pgP.size} noun="payments" />
          </Card>
          {m.committeeRoles.length > 0 && (
            <Card>
              <CardHeader title="Committees" />
              <ul className="flex flex-wrap gap-2 p-4">
                {m.committeeRoles.map((c) => (
                  <Pill key={c.id} tone="blue">
                    {c.committee.name} · {c.designation}
                  </Pill>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
