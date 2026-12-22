import Link from "next/link";
import { Building2, CalendarClock, CheckCircle2, Eye, PauseCircle, Pencil, Plus, Power } from "lucide-react";
import { BrandMark } from "@/components/admin-shell";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterSelect, Pagination, pageOf, sp } from "@/components/list-tools";
import { Card, EmptyState, LinkButton, MiniStat, PageHeader, StatusPill, Table, Td, Th } from "@/components/ui";
import { db } from "@/lib/db";
import { orgStatus } from "@/lib/domain";
import { fmtDate, inr, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { toggleOrganization } from "@/server/super";

export const metadata = { title: "Organizations" };

export default async function OrganizationsPage({ searchParams }: PageProps<"/admin/organizations">) {
  const params = await searchParams;
  const q = sp(params, "q") ?? "";
  const status = sp(params, "status") ?? "";
  const today = todayUTC();
  const all = await db.organization.findMany({ orderBy: { createdAt: "asc" }, include: { _count: { select: { members: true } } } });
  const withStatus = all.map((o) => ({ ...o, st: orgStatus(o, today) }));
  const counts = {
    total: all.length,
    active: withStatus.filter((o) => o.st === "ACTIVE" || o.st === "EXPIRING").length,
    inactive: withStatus.filter((o) => o.st === "INACTIVE").length,
    expiring: withStatus.filter((o) => o.st === "EXPIRING").length,
  };
  const filtered = withStatus.filter(
    (o) =>
      (!q || o.name.toLowerCase().includes(q.toLowerCase()) || o.slug.includes(q.toLowerCase())) &&
      (!status || o.st === status || (status === "ACTIVE" && o.st === "EXPIRING")),
  );
  const { page, size, skip } = pageOf(params, 10);
  const rows = filtered.slice(skip, skip + size);

  return (
    <>
      <PageHeader
        title="Organization Management"
        subtitle="Create and manage club/organization accounts and their subscriptions."
        actions={
          <LinkButton href="/admin/organizations/new">
            <Plus className="h-4 w-4" /> Add Organization
          </LinkButton>
        }
      />
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={Building2} tone="blue" label="Total Organizations" value={counts.total} />
        <MiniStat icon={CheckCircle2} tone="green" label="Active" value={counts.active} />
        <MiniStat icon={PauseCircle} tone="amber" label="Inactive" value={counts.inactive} />
        <MiniStat icon={CalendarClock} tone="rose" label="Expiring Soon" value={counts.expiring} sub="Next 30 days" />
      </div>
      <Card>
        <FilterBar base="/admin/organizations" q={q} qPlaceholder="Search organization…">
          <FilterSelect
            name="status"
            label="Status"
            value={status}
            options={[
              { value: "", label: "All Status" },
              { value: "ACTIVE", label: "Active" },
              { value: "EXPIRING", label: "Expiring Soon" },
              { value: "INACTIVE", label: "Inactive" },
              { value: "UPCOMING", label: "Upcoming" },
            ]}
          />
        </FilterBar>
        <div className="p-4">
          {rows.length === 0 ? (
            <EmptyState icon={Building2} title="No organizations found" text="Try a different search or add a new organization." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>#</Th>
                  <Th>Logo</Th>
                  <Th>Organization Name</Th>
                  <Th className="text-right">Monthly Amount</Th>
                  <Th>Activation Period</Th>
                  <Th>Members</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o, i) => (
                  <tr key={o.id} className="hover:bg-slate-50/60">
                    <Td>{skip + i + 1}</Td>
                    <Td>
                      <BrandMark logo={fileUrl(o.logoFileId)} />
                    </Td>
                    <Td>
                      <Link href={`/admin/organizations/${o.id}`} className="font-semibold hover:text-brand-600">
                        {o.name}
                      </Link>
                      <p className="text-xs text-muted">/o/{o.slug}</p>
                    </Td>
                    <Td className="text-right font-medium">{inr(o.monthlyAmount, { decimals: true })}</Td>
                    <Td className="whitespace-nowrap text-muted">
                      {fmtDate(o.startDate)} – {fmtDate(o.endDate)}
                    </Td>
                    <Td>{o._count.members}</Td>
                    <Td>
                      <StatusPill status={o.st} />
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1.5">
                        <Link href={`/admin/organizations/${o.id}`} className="rounded-lg bg-brand-50 p-2 text-brand-600 hover:bg-brand-100" title="View">
                          <Eye className="h-4 w-4" />
                        </Link>
                        <Link href={`/admin/organizations/${o.id}/edit`} className="rounded-lg bg-brand-50 p-2 text-brand-600 hover:bg-brand-100" title="Edit">
                          <Pencil className="h-4 w-4" />
                        </Link>
                        <InlineAction action={toggleOrganization} hidden={{ id: o.id }} confirm={o.isActive ? `Deactivate ${o.name}? Its admins and members will be blocked.` : `Activate ${o.name}?`}>
                          <button className={o.isActive ? "rounded-lg bg-rose-50 p-2 text-rose-600 hover:bg-rose-100" : "rounded-lg bg-emerald-50 p-2 text-emerald-600 hover:bg-emerald-100"} title={o.isActive ? "Deactivate" : "Activate"}>
                            <Power className="h-4 w-4" />
                          </button>
                        </InlineAction>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
        <Pagination base="/admin/organizations" params={params} total={filtered.length} page={page} size={size} noun="organizations" />
      </Card>
    </>
  );
}
